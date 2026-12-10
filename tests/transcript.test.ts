import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { SpeechToken } from "@/lib/speech/types";
import { buildSegments, formatClock, speakerDisplayName, speakerOrder } from "@/lib/transcript";

const word = (text: string, speaker: string, startMs: number): SpeechToken => ({
  text,
  speaker,
  startMs,
  endMs: startMs + 400,
  isPunctuation: false,
  attachesToPrevious: false,
  isEos: false,
});
const punct = (text: string, speaker: string, startMs: number, isEos = false): SpeechToken => ({
  ...word(text, speaker, startMs),
  endMs: startMs,
  isPunctuation: true,
  attachesToPrevious: true,
  isEos,
});

describe("buildSegments", () => {
  it("joins words and attaches punctuation to the previous word", () => {
    const segments = buildSegments([word("Halo", "S1", 0), punct(",", "S1", 400), word("semua", "S1", 500)]);
    assert.equal(segments.length, 1);
    assert.equal(segments[0].text, "Halo, semua");
    assert.deepEqual(segments[0].words, [
      [0, 400, "Halo"],
      [500, 900, "semua"],
    ]);
    assert.equal(segments[0].endMs, 900);
  });

  it("starts a new segment at end of sentence and on speaker change", () => {
    const segments = buildSegments([
      word("Oke", "S1", 0),
      punct(".", "S1", 400, true),
      word("Lanjut", "S1", 1000),
      word("Siap", "S2", 2000),
    ]);
    assert.deepEqual(
      segments.map((s) => [s.speaker, s.text]),
      [
        ["S1", "Oke."],
        ["S1", "Lanjut"],
        ["S2", "Siap"],
      ],
    );
  });

  it("drops punctuation that arrives before any word", () => {
    assert.deepEqual(buildSegments([punct(".", "S1", 0, true)]), []);
  });

  it("lists speakers in order of first appearance", () => {
    const segments = buildSegments([word("a", "S2", 0), punct(".", "S2", 1, true), word("b", "S1", 2), word("c", "S2", 3)]);
    assert.deepEqual(speakerOrder(segments), ["S2", "S1"]);
  });
});

describe("formatClock", () => {
  it("formats minutes and hours", () => {
    assert.equal(formatClock(0), "00:00");
    assert.equal(formatClock(65_999), "01:05");
    assert.equal(formatClock(3_725_000), "1:02:05");
  });
});

describe("speakerDisplayName", () => {
  it("marks unconfirmed matches and ignored voices", () => {
    assert.equal(speakerDisplayName({ displayIndex: 3 }), "Pembicara 3");
    assert.equal(speakerDisplayName({ displayIndex: 1, personName: "Devi", matchStatus: "confirmed" }), "Devi");
    assert.equal(speakerDisplayName({ displayIndex: 1, personName: "Devi", matchStatus: "suggested" }), "Devi?");
    assert.equal(speakerDisplayName({ displayIndex: 1, personName: "Devi", matchStatus: "ignored" }), "Tidak jelas");
  });
});
