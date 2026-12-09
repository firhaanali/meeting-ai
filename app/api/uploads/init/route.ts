import { randomUUID } from "node:crypto";
import { z } from "zod";
import { isAuthorized } from "@/lib/auth";
import { AUDIO_EXTENSIONS, audioPathname, createUploadUrl, MAX_AUDIO_BYTES } from "@/lib/blob";

const Body = z.object({
  filename: z.string().min(1).max(255),
  size: z.number().int().positive().max(MAX_AUDIO_BYTES).optional(),
  source: z.enum(["upload", "ios_shortcut", "extension"]).default("upload"),
});

export async function POST(req: Request) {
  if (!(await isAuthorized(req))) return Response.json({ error: "unauthorized" }, { status: 401 });

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "invalid_body", details: z.flattenError(parsed.error) }, { status: 400 });
  }

  const ext = parsed.data.filename.split(".").pop()?.toLowerCase() ?? "";
  const contentTypes = AUDIO_EXTENSIONS[ext];
  if (!contentTypes) {
    return Response.json({ error: "unsupported_format", supported: Object.keys(AUDIO_EXTENSIONS) }, { status: 415 });
  }

  const uploadId = randomUUID();
  const { url, validUntil } = await createUploadUrl(audioPathname(uploadId, ext), contentTypes);
  const completeUrl = new URL("/api/uploads/complete", req.url);
  completeUrl.search = new URLSearchParams({
    upload_id: uploadId,
    filename: parsed.data.filename,
    source: parsed.data.source,
  }).toString();
  return Response.json({
    upload_id: uploadId,
    upload_url: url,
    method: "PUT",
    content_type: contentTypes[0],
    expires_at: new Date(validUntil).toISOString(),
    complete_url: completeUrl.toString(),
  });
}
