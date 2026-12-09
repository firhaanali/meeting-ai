import type { Word } from "@/lib/db/schema";
import type { SpeechToken } from "@/lib/speech/types";

export type BuiltSegment = {
  speaker: string;
  startMs: number;
  endMs: number;
  text: string;
  words: Word[];
};

export function buildSegments(tokens: SpeechToken[]): BuiltSegment[] {
  const segments: BuiltSegment[] = [];
  let current: BuiltSegment | null = null;
  let closed = true;

  for (const tok of tokens) {
    if (tok.isPunctuation) {
      if (!current) continue;
      current.text += tok.attachesToPrevious ? tok.text : ` ${tok.text}`;
      if (tok.isEos) closed = true;
      continue;
    }
    if (closed || !current || current.speaker !== tok.speaker) {
      current = { speaker: tok.speaker, startMs: tok.startMs, endMs: tok.endMs, text: tok.text, words: [] };
      segments.push(current);
      closed = false;
    } else {
      current.text += ` ${tok.text}`;
    }
    current.endMs = tok.endMs;
    current.words.push([tok.startMs, tok.endMs, tok.text]);
  }
  return segments;
}

export function speakerOrder(segments: BuiltSegment[]) {
  return [...new Set(segments.map((s) => s.speaker))];
}

export function formatClock(ms: number) {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function speakerDisplayName(speaker: {
  displayIndex: number;
  personName?: string | null;
  matchStatus?: string | null;
}) {
  if (speaker.matchStatus === "ignored") return "Tidak jelas";
  if (!speaker.personName) return `Pembicara ${speaker.displayIndex}`;
  // Unconfirmed automatic matches must never look certain.
  return speaker.matchStatus === "suggested" ? `${speaker.personName}?` : speaker.personName;
}
