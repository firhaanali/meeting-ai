import { eq } from "drizzle-orm";
import { start } from "workflow/api";
import { z } from "zod";
import { isAuthorized } from "@/lib/auth";
import { AUDIO_EXTENSIONS, audioPathname, headOrNull } from "@/lib/blob";
import { getDb, t } from "@/lib/db";
import { processMeeting } from "@/workflows/process-meeting";

const Body = z.object({
  upload_id: z.uuid(),
  filename: z.string().min(1).max(255),
  title: z.string().trim().max(200).optional(),
  source: z.enum(["upload", "ios_shortcut", "extension"]).default("upload"),
  recorded_at: z.iso.datetime({ offset: true }).optional(),
});

export async function POST(req: Request) {
  if (!(await isAuthorized(req))) {
    return Response.json(
      { error: "unauthorized", message: "Gagal: token tidak valid atau sudah dicabut" },
      { status: 401 },
    );
  }

  const query = Object.fromEntries(new URL(req.url).searchParams);
  const json = await req.json().catch(() => null);
  const parsed = Body.safeParse({ ...query, ...(json && typeof json === "object" ? json : {}) });
  if (!parsed.success) {
    return Response.json(
      { error: "invalid_body", message: "Gagal: data upload tidak lengkap", details: z.flattenError(parsed.error) },
      { status: 400 },
    );
  }
  const body = parsed.data;
  const ext = body.filename.split(".").pop()?.toLowerCase() ?? "";
  if (!AUDIO_EXTENSIONS[ext]) {
    return Response.json(
      { error: "unsupported_format", message: "Gagal: format file tidak didukung" },
      { status: 415 },
    );
  }

  const db = getDb();
  const meetingId = body.upload_id;
  const [existing] = await db.select({ id: t.meetings.id }).from(t.meetings).where(eq(t.meetings.id, meetingId));
  const meetingUrl = new URL(`/meetings/${meetingId}`, req.url).toString();
  if (existing)
    return Response.json({ meeting_id: meetingId, meeting_url: meetingUrl, message: "Sudah terkirim sebelumnya" });

  const pathname = audioPathname(meetingId, ext);
  const blob = await headOrNull(pathname);
  if (!blob) {
    return Response.json(
      { error: "file_not_uploaded", message: "Gagal: file belum ter-upload, coba kirim ulang" },
      { status: 409 },
    );
  }

  const recordedAt = body.recorded_at ? new Date(body.recorded_at) : new Date();
  const fallbackTitle = `Rekaman ${recordedAt.toLocaleString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" })}`;

  await db.batch([
    db.insert(t.meetings).values({
      id: meetingId,
      title: body.title || fallbackTitle,
      autoTitle: !body.title,
      source: body.source,
      recordedAt,
      status: "uploaded",
    }),
    db.insert(t.audioFiles).values({
      meetingId,
      blobPathname: pathname,
      contentType: blob.contentType,
      sizeBytes: blob.size,
    }),
  ]);

  const run = await start(processMeeting, [meetingId]);
  await db
    .update(t.meetings)
    .set({ workflowRunId: run.runId, status: "processing", currentStep: "queued" })
    .where(eq(t.meetings.id, meetingId));

  return Response.json(
    { meeting_id: meetingId, meeting_url: meetingUrl, message: "Terkirim ke Meeting AI, sedang diproses" },
    { status: 201 },
  );
}
