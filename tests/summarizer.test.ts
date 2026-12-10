import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { chunkTranscript, formatTranscript, type TranscriptLine } from "@/lib/summarizer";

const line = (seq: number, startMs: number, text = "kalimat"): TranscriptLine => ({ seq, startMs, speaker: "Devi", text });

describe("formatTranscript", () => {
  it("prefixes each line with segment id and mm:ss", () => {
    assert.equal(formatTranscript([line(7, 125_000, "Oke")]), "[#7 02:05] Devi: Oke");
  });
});

describe("chunkTranscript", () => {
  it("keeps a short transcript in one chunk", () => {
    const lines = [line(1, 0), line(2, 20 * 60_000)];
    assert.deepEqual(chunkTranscript(lines, 10_000), [lines]);
  });

  it("splits a long transcript into time windows without empty chunks", () => {
    const lines = [line(1, 0), line(2, 5 * 60_000), line(3, 40 * 60_000)];
    const chunks = chunkTranscript(lines, 10, 15 * 60_000);
    assert.deepEqual(
      chunks.map((c) => c.map((l) => l.seq)),
      [[1, 2], [3]],
    );
  });
});
