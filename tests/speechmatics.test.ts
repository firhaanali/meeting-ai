import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { speechmatics } from "@/lib/speech/speechmatics";

describe("speechmatics.parse", () => {
  it("maps json-v2 results to tokens, duration and speaker identifiers", () => {
    const result = speechmatics.parse({
      job: { duration: 12.5 },
      results: [
        { type: "word", start_time: 0.1, end_time: 0.52, alternatives: [{ content: "Halo", speaker: "S1" }] },
        { type: "punctuation", start_time: 0.52, end_time: 0.52, is_eos: true, attaches_to: "previous", alternatives: [{ content: "." }] },
        { type: "word", start_time: 1, end_time: 1.4, alternatives: [] },
      ],
      speakers: [{ label: "S1", speaker_identifiers: ["id-1"] }],
    });

    assert.equal(result.durationMs, 12_500);
    assert.deepEqual(result.speakers, [{ label: "S1", identifiers: ["id-1"] }]);
    assert.equal(result.tokens.length, 2);
    assert.deepEqual(result.tokens[0], {
      startMs: 100,
      endMs: 520,
      text: "Halo",
      speaker: "S1",
      isPunctuation: false,
      attachesToPrevious: false,
      isEos: false,
    });
    assert.equal(result.tokens[1].speaker, "UU");
    assert.equal(result.tokens[1].attachesToPrevious, true);
    assert.equal(result.tokens[1].isEos, true);
  });
});
