import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";
import { and, count, eq, gt, isNull, lt, sql } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb, t } from "@/lib/db";

const SESSION_COOKIE = "mai_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILED_LOGINS = 5;
const MAX_PASSWORD_LENGTH = 256;

// Verifying against a dummy hash keeps response time the same whether or not the username exists.
let dummyHash: Promise<string> | null = null;
const getDummyHash = () => (dummyHash ??= hash(randomBytes(16).toString("hex")));

export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");

export type User = { id: string; username: string };

export async function getCurrentUser(): Promise<User | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const [row] = await getDb()
    .select({ id: t.appUser.id, username: t.appUser.username })
    .from(t.sessions)
    .innerJoin(t.appUser, eq(t.sessions.userId, t.appUser.id))
    // DB clock instead of `new Date()`: Server Components may not read the current time while prerendering.
    .where(and(eq(t.sessions.tokenHash, sha256(token)), gt(t.sessions.expiresAt, sql`now()`)))
    .limit(1);
  return row ?? null;
}

export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function isAuthorized(req: Request): Promise<boolean> {
  const auth = req.headers.get("authorization");
  if (auth?.startsWith("Bearer ")) {
    const db = getDb();
    const tokenHash = sha256(auth.slice("Bearer ".length).trim());
    const [row] = await db
      .update(t.apiTokens)
      .set({ lastUsedAt: new Date() })
      .where(and(eq(t.apiTokens.tokenHash, tokenHash), isNull(t.apiTokens.revokedAt)))
      .returning({ id: t.apiTokens.id });
    return Boolean(row);
  }
  return (await getCurrentUser()) !== null;
}

async function clientIp() {
  const h = await headers();
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}

export async function login(username: string, password: string): Promise<"ok" | "invalid" | "rate_limited"> {
  const db = getDb();
  const ip = await clientIp();
  if (username.length > 100 || password.length > MAX_PASSWORD_LENGTH) return "invalid";

  await db.batch([
    db.delete(t.loginAttempts).where(lt(t.loginAttempts.createdAt, new Date(Date.now() - LOGIN_WINDOW_MS))),
    db.delete(t.sessions).where(lt(t.sessions.expiresAt, sql`now()`)),
  ]);

  // Record the attempt before counting, so parallel requests cannot all pass the limit check.
  const [attempt] = await db
    .insert(t.loginAttempts)
    .values({ ip, success: false })
    .returning({ id: t.loginAttempts.id });
  const [{ failed }] = await db
    .select({ failed: count() })
    .from(t.loginAttempts)
    .where(
      and(
        eq(t.loginAttempts.ip, ip),
        eq(t.loginAttempts.success, false),
        gt(t.loginAttempts.createdAt, new Date(Date.now() - LOGIN_WINDOW_MS)),
      ),
    );
  if (failed > MAX_FAILED_LOGINS) return "rate_limited";

  const [user] = await db.select().from(t.appUser).where(eq(t.appUser.username, username)).limit(1);
  const ok = await verify(user?.passwordHash ?? (await getDummyHash()), password).then(
    (valid) => valid && Boolean(user),
  );
  if (ok) await db.update(t.loginAttempts).set({ success: true }).where(eq(t.loginAttempts.id, attempt.id));
  if (!user || !ok) return "invalid";

  const token = newToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.insert(t.sessions).values({ userId: user.id, tokenHash: sha256(token), expiresAt });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
  return "ok";
}

export async function logout() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token)
    await getDb()
      .delete(t.sessions)
      .where(eq(t.sessions.tokenHash, sha256(token)));
  store.delete(SESSION_COOKIE);
}
