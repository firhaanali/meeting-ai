import { createWebhook, FatalError, sleep } from "workflow";
import type { SummaryCall } from "@/lib/summarizer";
import {
  checkSpeechJob,
  countSummaryChunks,
  findReusableSpeechJob,
  hasTranscript,
  markDone,
  markFailed,
  markStep,
  notifyFailure,
  mergeChunkSummaries,
  pruneExpiredAudio,
  saveSummary,
  storeTranscript,
  submitSpeechJob,
  summarizeChunk,
} from "./steps";

const POLL_INTERVAL = "2m";
const MAX_POLLS = 60; // ~2 hours

export async function processMeeting(meetingId: string) {
  "use workflow";

  // Finished steps persist their output and are skipped, so a re-run resumes where the last one failed.
  try {
    if (!(await hasTranscript(meetingId))) {
      await markStep(meetingId, "transcribe");
      const existing = await findReusableSpeechJob(meetingId);

      if (!existing) {
        const webhook = createWebhook();
        await webhook.getConflict();
        const jobId = await submitSpeechJob(meetingId, webhook.url);
        await waitForSpeechJob(jobId, webhook);
      } else if (existing.status === "running") {
        await waitForSpeechJob(existing.providerJobId, null);
      }

      await markStep(meetingId, "store_transcript");
      await storeTranscript(meetingId);
    }

    await markStep(meetingId, "summarize");
    const chunkCount = await countSummaryChunks(meetingId);
    const calls: SummaryCall[] = [];
    for (let i = 0; i < chunkCount; i++) calls.push(await summarizeChunk(meetingId, i));
    if (calls.length > 1)
      calls.push(
        await mergeChunkSummaries(
          meetingId,
          calls.map((c) => c.summary),
        ),
      );
    await saveSummary(
      meetingId,
      calls.at(-1)!.summary,
      calls.map((c) => c.usage),
    );

    await markDone(meetingId);
  } catch (err) {
    await markFailed(meetingId, err instanceof Error ? err.message : String(err));
    try {
      await notifyFailure(meetingId);
    } catch (notifyErr) {
      console.warn("Failure email not sent", notifyErr);
    }
    throw err;
  }

  try {
    await pruneExpiredAudio();
  } catch (err) {
    console.warn("Audio pruning failed", err);
  }
}

async function waitForSpeechJob(jobId: string, webhook: PromiseLike<unknown> | null) {
  let called = false;
  const callback = webhook ? Promise.resolve(webhook).then(() => (called = true)) : null;

  for (let i = 0; i < MAX_POLLS; i++) {
    await Promise.race(callback && !called ? [callback, sleep(POLL_INTERVAL)] : [sleep(POLL_INTERVAL)]);
    const state = await checkSpeechJob(jobId);
    if (state.status === "done") return;
    if (state.status === "failed") throw new FatalError(`Transkripsi gagal: ${state.error}`);
  }
  throw new FatalError("Transkripsi tidak selesai dalam 2 jam");
}
