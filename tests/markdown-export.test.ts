import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { exportFilename, meetingMarkdown } from "@/lib/markdown-export";

describe("meetingMarkdown", () => {
  it("renders summary, checked action items and merges consecutive sentences per speaker", () => {
    const markdown = meetingMarkdown({
      title: "Review limit",
      dateLabel: "Rabu, 9 Desember 2026",
      durationMs: 65_000,
      summary: {
        overview: "Membahas limit.",
        keyPoints: [],
        decisions: [{ text: "Pakai limit baru", refMs: 5_000 }],
        actionItems: [{ text: "Kirim memo", owner: "Clara", due: "Jumat", refMs: 12_000, done: true }],
        openQuestions: [],
      },
      segments: [
        { startMs: 0, speakerName: "Devi", text: "Halo." },
        { startMs: 2_000, speakerName: "Devi", text: "Kita mulai." },
        { startMs: 5_000, speakerName: "Clara", text: "Siap." },
      ],
    });
    assert.equal(
      markdown,
      [
        "# Review limit",
        "",
        "Rabu, 9 Desember 2026 · 01:05 · 2 pembicara",
        "",
        "## Ringkasan",
        "",
        "Membahas limit.",
        "",
        "## Action item",
        "",
        "**Clara**",
        "",
        "- [x] Kirim memo (tenggat: Jumat) (00:12)",
        "",
        "## Keputusan",
        "",
        "- Pakai limit baru (00:05)",
        "",
        "## Transkrip",
        "",
        "**Devi** · 00:00",
        "",
        "Halo. Kita mulai.",
        "",
        "**Clara** · 00:05",
        "",
        "Siap.",
        "",
      ].join("\n"),
    );
  });

  it("still exports the transcript when there is no summary", () => {
    const markdown = meetingMarkdown({ title: "x", dateLabel: "", durationMs: null, summary: null, segments: [] });
    assert.equal(markdown, "# x\n");
  });
});

describe("exportFilename", () => {
  it("builds a safe ASCII file name", () => {
    assert.equal(exportFilename("Review Daily Limit, Condition Code 70 / Pahala"), "review-daily-limit-condition-code-70-pahala.md");
    assert.equal(exportFilename("Rapat café ☕"), "rapat-cafe.md");
    assert.equal(exportFilename("???"), "meeting.md");
  });
});
