import { eq } from "drizzle-orm";
import { z } from "zod";
import { isAuthorized } from "@/lib/auth";
import { createReadUrl } from "@/lib/blob";
import { getDb, t } from "@/lib/db";

const PLAYBACK_URL_TTL_MS = 3 * 60 * 60 * 1000;

export async function GET(req: Request, { params }: RouteContext<"/api/meetings/[id]/audio">) {
  if (!(await isAuthorized(req))) return new Response("Unauthorized", { status: 401 });
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return new Response("Not found", { status: 404 });

  const [audio] = await getDb()
    .select({ pathname: t.audioFiles.blobPathname })
    .from(t.audioFiles)
    .where(eq(t.audioFiles.meetingId, id))
    .limit(1);
  if (!audio) return new Response("Not found", { status: 404 });

  return new Response(null, {
    status: 302,
    headers: {
      Location: await createReadUrl(audio.pathname, PLAYBACK_URL_TTL_MS),
      "Cache-Control": "private, no-store",
    },
  });
}
