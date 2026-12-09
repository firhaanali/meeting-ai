// Usage: npm run user:create -- <username>
import { createInterface } from "node:readline/promises";
import { hash } from "@node-rs/argon2";
import { getDb, t } from "@/lib/db";

const username = process.argv[2];
if (!username) {
  console.error("Usage: npm run user:create -- <username>");
  process.exit(1);
}

const rl = createInterface({ input: process.stdin, output: process.stdout });
const password = await rl.question("Password (min. 12 karakter): ");
rl.close();
if (password.length < 12) {
  console.error("Password terlalu pendek.");
  process.exit(1);
}

const passwordHash = await hash(password);
await getDb()
  .insert(t.appUser)
  .values({ username, passwordHash })
  .onConflictDoUpdate({ target: t.appUser.username, set: { passwordHash } });
console.log(`User "${username}" siap.`);
