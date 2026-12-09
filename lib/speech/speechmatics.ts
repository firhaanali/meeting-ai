import { FatalError, RetryableError } from "workflow";
import type { SpeechJobStatus, SpeechProvider, SpeechResult, SpeechToken } from "./types";

type SmResult = {
  type: "word" | "punctuation" | "entity";
  start_time: number;
  end_time: number;
  attaches_to?: "previous" | "next" | "both" | "none";
  is_eos?: boolean;
  alternatives?: { content: string; speaker?: string }[];
};

type SmTranscript = {
  job: { duration: number };
  results: SmResult[];
  speakers?: { label: string; speaker_identifiers: string[] }[];
};

const baseUrl = () => `https://${process.env.SPEECHMATICS_REGION ?? "eu1"}.asr.api.speechmatics.com/v2`;

async function call(path: string, init: RequestInit = {}) {
  let res: Response;
  try {
    res = await fetch(`${baseUrl()}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${process.env.SPEECHMATICS_API_KEY}`, ...init.headers },
    });
  } catch (err) {
    throw new RetryableError(`Speechmatics network error: ${(err as Error).message}`);
  }
  if (res.status === 429 || res.status >= 500) {
    throw new RetryableError(`Speechmatics ${res.status}`, { retryAfter: "1m" });
  }
  return res;
}

export const speechmatics: SpeechProvider = {
  name: "speechmatics",
  costPerHourUsd: Number(process.env.SPEECH_COST_PER_HOUR_USD ?? 0),

  async submit({ audioUrl, language, vocabulary, knownSpeakers, webhookUrl }) {
    const config = {
      type: "transcription",
      fetch_data: { url: audioUrl },
      transcription_config: {
        language,
        model: process.env.SPEECHMATICS_MODEL ?? "standard",
        diarization: "speaker",
        speaker_diarization_config: {
          get_speakers: true,
          ...(knownSpeakers.length
            ? { speakers: knownSpeakers.map((s) => ({ label: s.label, speaker_identifiers: s.identifiers })) }
            : {}),
        },
        ...(vocabulary.length
          ? {
              additional_vocab: vocabulary.map(({ content, soundsLike }) => ({
                content,
                ...(soundsLike.length ? { sounds_like: soundsLike } : {}),
              })),
            }
          : {}),
      },
      ...(webhookUrl ? { notification_config: [{ url: webhookUrl, contents: ["jobinfo"] }] } : {}),
    };
    const form = new FormData();
    form.set("config", JSON.stringify(config));
    const res = await call("/jobs", { method: "POST", body: form });
    if (!res.ok) throw new FatalError(`Speechmatics rejected job: ${res.status} ${await res.text()}`);
    const { id } = (await res.json()) as { id: string };
    return id;
  },

  async status(jobId): Promise<SpeechJobStatus> {
    const res = await call(`/jobs/${jobId}`);
    if (!res.ok) throw new FatalError(`Speechmatics job lookup failed: ${res.status}`);
    const { job } = (await res.json()) as { job: { status: string; errors?: { message: string }[] } };
    if (job.status === "done") return { status: "done" };
    if (job.status === "running") return { status: "running" };
    return { status: "failed", error: job.errors?.map((e) => e.message).join("; ") || job.status };
  },

  async fetchRaw(jobId) {
    const res = await call(`/jobs/${jobId}/transcript?format=json-v2`);
    if (!res.ok) throw new FatalError(`Speechmatics transcript fetch failed: ${res.status}`);
    return res.json();
  },

  parse(raw): SpeechResult {
    const data = raw as SmTranscript;
    const tokens: SpeechToken[] = [];
    for (const r of data.results) {
      const alt = r.alternatives?.[0];
      if (!alt) continue;
      tokens.push({
        startMs: Math.round(r.start_time * 1000),
        endMs: Math.round(r.end_time * 1000),
        text: alt.content,
        speaker: alt.speaker ?? "UU",
        isPunctuation: r.type === "punctuation",
        attachesToPrevious: r.type === "punctuation" && r.attaches_to !== "next",
        isEos: Boolean(r.is_eos),
      });
    }
    return {
      durationMs: Math.round(data.job.duration * 1000),
      tokens,
      speakers: (data.speakers ?? []).map((s) => ({ label: s.label, identifiers: s.speaker_identifiers })),
    };
  },

  async remove(jobId) {
    const res = await call(`/jobs/${jobId}?force=true`, { method: "DELETE" });
    if (!res.ok && res.status !== 404) throw new Error(`Speechmatics delete failed: ${res.status}`);
  },
};
