import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray, lt, max, sql } from "drizzle-orm";
import { FatalError, getStepMetadata } from "workflow";
import { audioRetentionDays, createReadUrl, deleteBlobs, putJson, readJson, speechResultPathname } from "@/lib/blob";
import { getDb, t } from "@/lib/db";
import { emailConfigured, sendEmail } from "@/lib/email";
import { getSpeechProvider } from "@/lib/speech";
import { stepLabel } from "@/lib/status";
import {
  chunkTranscript,
  mergeSummaries,
  summarizeLines,
  type Summary,
  type SummaryCall,
  type TranscriptLine,
} from "@/lib/summarizer";
import { buildSegments, speakerDisplayName, speakerOrder } from "@/lib/transcript";
import { loadVocabulary } from "@/lib/vocabulary";
import { loadVoiceLibrary } from "@/lib/voice-library";

const AUDIO_URL_TTL_MS = 6 * 60 * 60 * 1000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const INSERT_CHUNK = 400;
const maxSummaryChars = () => Number(process.env.SUMMARY_MAX_INPUT_CHARS ?? 300_000);

export async function markStep(meetingId: string, step: string) {
  "use step";
  await getDb()
    .update(t.meetings)
    .set({ status: "processing", currentStep: step, error: null, updatedAt: new Date() })
    .where(eq(t.meetings.id, meetingId));
}

export async function markDone(meetingId: string) {
  "use step";
  await getDb()
    .update(t.meetings)
    .set({ status: "done", currentStep: null, error: null, updatedAt: new Date() })
    .where(eq(t.meetings.id, meetingId));
}

export async function markFailed(meetingId: string, message: string) {
  "use step";
  await getDb()
    .update(t.meetings)
    .set({ status: "failed", error: message.slice(0, 1000), updatedAt: new Date() })
    .where(eq(t.meetings.id, meetingId));
}

export async function notifyFailure(meetingId: string) {
  "use step";
  if (!emailConfigured()) return;
  const [meeting] = await getDb()
    .select({ title: t.meetings.title, step: t.meetings.currentStep, error: t.meetings.error })
    .from(t.meetings)
    .where(eq(t.meetings.id, meetingId))
    .limit(1);
  if (!meeting) return;
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  await sendEmail({
    subject: `Gagal diproses: ${meeting.title}`,
    text: [
      `Meeting "${meeting.title}" gagal di tahap ${stepLabel(meeting.step)}.`,
      "",
      `Penyebab: ${meeting.error ?? "tidak diketahui"}`,
      "",
      host ? `Buka meeting lalu tekan "Coba lagi": https://${host}/meetings/${meetingId}` : "",
    ].join("\n"),
    idempotencyKey: `meeting-failed:${getStepMetadata().stepId}`,
  });
}

export async function hasTranscript(meetingId: string) {
  "use step";
  const [row] = await getDb()
    .select({ id: t.transcriptSegments.id })
    .from(t.transcriptSegments)
    .where(eq(t.transcriptSegments.meetingId, meetingId))
    .limit(1);
  return Boolean(row);
}

export async function findReusableSpeechJob(meetingId: string) {
  "use step";
  const [job] = await getDb()
    .select({ providerJobId: t.speechJobs.providerJobId, status: t.speechJobs.status })
    .from(t.speechJobs)
    .where(and(eq(t.speechJobs.meetingId, meetingId), inArray(t.speechJobs.status, ["running", "done"])))
    .orderBy(desc(t.speechJobs.createdAt))
    .limit(1);
  return job ?? null;
}

export async function submitSpeechJob(meetingId: string, webhookUrl: string) {
  "use step";
  const db = getDb();
  const provider = getSpeechProvider();
  const [audio] = await db.select().from(t.audioFiles).where(eq(t.audioFiles.meetingId, meetingId)).limit(1);
  const [meeting] = await db.select().from(t.meetings).where(eq(t.meetings.id, meetingId)).limit(1);
  if (!audio || !meeting) throw new FatalError("Meeting atau file audio tidak ditemukan");

  // A localhost callback is unreachable for the vendor; status polling covers it.
  const reachableWebhook = new URL(webhookUrl).hostname === "localhost" ? null : webhookUrl;

  const providerJobId = await provider.submit({
    audioUrl: await createReadUrl(audio.blobPathname, AUDIO_URL_TTL_MS),
    language: meeting.language,
    vocabulary: await loadVocabulary(),
    knownSpeakers: await loadVoiceLibrary(),
    webhookUrl: reachableWebhook,
  });
  await db.insert(t.speechJobs).values({ meetingId, provider: provider.name, providerJobId, status: "running" });
  return providerJobId;
}

export async function checkSpeechJob(providerJobId: string) {
  "use step";
  const state = await getSpeechProvider().status(providerJobId);
  if (state.status === "failed") {
    await getDb()
      .update(t.speechJobs)
      .set({ status: "failed", finishedAt: new Date() })
      .where(eq(t.speechJobs.providerJobId, providerJobId));
  }
  return state;
}

export async function storeTranscript(meetingId: string) {
  "use step";
  const db = getDb();
  const provider = getSpeechProvider();
  const [job] = await db
    .select()
    .from(t.speechJobs)
    .where(and(eq(t.speechJobs.meetingId, meetingId), inArray(t.speechJobs.status, ["running", "done"])))
    .orderBy(desc(t.speechJobs.createdAt))
    .limit(1);
  if (!job) throw new FatalError("Job transkripsi tidak ditemukan");

  let raw = job.rawResultPathname ? await readJson<unknown>(job.rawResultPathname) : null;
  if (!raw) {
    raw = await provider.fetchRaw(job.providerJobId);
    const pathname = speechResultPathname(meetingId);
    await putJson(pathname, raw);
    await db
      .update(t.speechJobs)
      .set({ status: "done", rawResultPathname: pathname, finishedAt: new Date() })
      .where(eq(t.speechJobs.id, job.id));
    // Raw result is kept in our Blob; remove the vendor copy right away.
    await provider.remove(job.providerJobId).catch((err) => console.warn("Speech job delete failed", err));
  }

  const result = provider.parse(raw);
  const segments = buildSegments(result.tokens);
  if (segments.length === 0) throw new FatalError("Tidak ada ucapan yang terdeteksi di rekaman");

  const identifiers = new Map(result.speakers.map((s) => [s.label, s.identifiers]));
  const labels = speakerOrder(segments);
  // Labels equal to a person id were matched against the voice library by the vendor.
  const uuidLabels = labels.filter((l) => UUID_RE.test(l));
  const knownPersons = new Set(
    uuidLabels.length
      ? (await db.select({ id: t.persons.id }).from(t.persons).where(inArray(t.persons.id, uuidLabels))).map(
          (p) => p.id,
        )
      : [],
  );
  const speakerIds = new Map<string, string>();
  const speakerRows = labels.map((label, i) => {
    const id = randomUUID();
    speakerIds.set(label, id);
    const personId = knownPersons.has(label) ? label : null;
    return {
      id,
      meetingId,
      clusterLabel: label,
      displayIndex: i + 1,
      personId,
      // No score from the vendor, so a match is only a suggestion until the user confirms it.
      matchStatus: personId ? ("suggested" as const) : ("unknown" as const),
      speakerIdentifiers: identifiers.get(label) ?? null,
    };
  });
  const segmentRows = segments.map((s, i) => ({
    meetingId,
    seq: i + 1,
    meetingSpeakerId: speakerIds.get(s.speaker)!,
    startMs: s.startMs,
    endMs: s.endMs,
    text: s.text,
    words: s.words,
  }));

  const inserts = [];
  for (let i = 0; i < segmentRows.length; i += INSERT_CHUNK) {
    inserts.push(db.insert(t.transcriptSegments).values(segmentRows.slice(i, i + INSERT_CHUNK)));
  }
  await db.batch([
    db.delete(t.transcriptSegments).where(eq(t.transcriptSegments.meetingId, meetingId)),
    db.delete(t.meetingSpeakers).where(eq(t.meetingSpeakers.meetingId, meetingId)),
    db.insert(t.meetingSpeakers).values(speakerRows),
    ...inserts,
    db
      .update(t.meetings)
      .set({
        durationMs: result.durationMs,
        speechCostUsd: ((result.durationMs / 3_600_000) * provider.costPerHourUsd).toFixed(4),
        updatedAt: new Date(),
      })
      .where(eq(t.meetings.id, meetingId)),
  ]);
}

async function loadTranscriptLines(meetingId: string): Promise<TranscriptLine[]> {
  const rows = await getDb()
    .select({
      seq: t.transcriptSegments.seq,
      startMs: t.transcriptSegments.startMs,
      text: t.transcriptSegments.text,
      displayIndex: t.meetingSpeakers.displayIndex,
      matchStatus: t.meetingSpeakers.matchStatus,
      personName: t.persons.name,
    })
    .from(t.transcriptSegments)
    .leftJoin(t.meetingSpeakers, eq(t.transcriptSegments.meetingSpeakerId, t.meetingSpeakers.id))
    .leftJoin(t.persons, eq(t.meetingSpeakers.personId, t.persons.id))
    .where(eq(t.transcriptSegments.meetingId, meetingId))
    .orderBy(asc(t.transcriptSegments.seq));
  return rows.map((r) => ({
    seq: r.seq,
    startMs: r.startMs,
    text: r.text,
    speaker: speakerDisplayName({
      displayIndex: r.displayIndex ?? 0,
      personName: r.personName,
      matchStatus: r.matchStatus,
    }),
  }));
}

export async function countSummaryChunks(meetingId: string) {
  "use step";
  return chunkTranscript(await loadTranscriptLines(meetingId), maxSummaryChars()).length;
}

export async function summarizeChunk(meetingId: string, index: number): Promise<SummaryCall> {
  "use step";
  const chunks = chunkTranscript(await loadTranscriptLines(meetingId), maxSummaryChars());
  return summarizeLines(chunks[index]);
}

export async function mergeChunkSummaries(meetingId: string, partials: Summary[]): Promise<SummaryCall> {
  "use step";
  const lines = await loadTranscriptLines(meetingId);
  return mergeSummaries(partials, new Set(lines.map((l) => l.seq)));
}

export async function saveSummary(meetingId: string, final: Summary, calls: SummaryCall["usage"][]) {
  "use step";
  const db = getDb();
  const [{ latest }] = await db
    .select({ latest: max(t.summaries.version) })
    .from(t.summaries)
    .where(eq(t.summaries.meetingId, meetingId));
  const costs = calls.map((c) => c.costUsd);
  await db.batch([
    db.insert(t.summaries).values({
      meetingId,
      version: (latest ?? 0) + 1,
      llmModel: calls.at(-1)!.model,
      content: final,
      promptTokens: calls.reduce((n, c) => n + c.promptTokens, 0),
      completionTokens: calls.reduce((n, c) => n + c.completionTokens, 0),
      costUsd: costs.every((c) => c !== null) ? costs.reduce((n, c) => n + c!, 0).toFixed(6) : null,
    }),
    db
      .update(t.meetings)
      .set({
        title: sql`CASE WHEN ${t.meetings.autoTitle} THEN ${final.title_suggestion} ELSE ${t.meetings.title} END`,
      })
      .where(eq(t.meetings.id, meetingId)),
  ]);
}

// Storage only grows on upload, so expired audio is pruned whenever a new meeting finishes.
export async function pruneExpiredAudio() {
  "use step";
  const db = getDb();
  const expired = await db
    .select({ id: t.audioFiles.id, pathname: t.audioFiles.blobPathname })
    .from(t.audioFiles)
    .innerJoin(t.meetings, eq(t.audioFiles.meetingId, t.meetings.id))
    .where(
      and(
        eq(t.meetings.status, "done"),
        eq(t.meetings.keepAudio, false),
        lt(t.audioFiles.createdAt, sql`now() - make_interval(days => ${audioRetentionDays()})`),
      ),
    );
  if (expired.length === 0) return 0;
  await deleteBlobs(expired.map((a) => a.pathname));
  await db.delete(t.audioFiles).where(
    inArray(
      t.audioFiles.id,
      expired.map((a) => a.id),
    ),
  );
  return expired.length;
}
