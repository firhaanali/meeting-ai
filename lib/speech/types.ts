export type SpeechToken = {
  startMs: number;
  endMs: number;
  text: string;
  speaker: string;
  isPunctuation: boolean;
  attachesToPrevious: boolean;
  isEos: boolean;
};

export type SpeechResult = {
  durationMs: number;
  tokens: SpeechToken[];
  speakers: { label: string; identifiers: string[] }[];
};

export type VocabularyTerm = { content: string; soundsLike: string[] };

export type SpeechJobStatus = { status: "running" | "done" | "failed"; error?: string };

export interface SpeechProvider {
  name: string;
  costPerHourUsd: number;
  submit(input: {
    audioUrl: string;
    language: string;
    vocabulary: VocabularyTerm[];
    knownSpeakers: { label: string; identifiers: string[] }[];
    webhookUrl: string | null;
  }): Promise<string>;
  status(jobId: string): Promise<SpeechJobStatus>;
  fetchRaw(jobId: string): Promise<unknown>;
  parse(raw: unknown): SpeechResult;
  remove(jobId: string): Promise<void>;
}
