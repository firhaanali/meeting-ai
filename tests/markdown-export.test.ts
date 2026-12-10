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
        actionItems: [{ text: "Kirim memo", owner: "Budi", due: "Jumat", refMs: 12_000, done: true }],
        openQuestions: [],
      },
      segments: [
        { startMs: 0, speakerName: "Sari", text: "Halo." },
        { startMs: 2_000, speakerName: "Sari", text: "Kita mulai." },
        { startMs: 5_000, speakerName: "Budi", text: "Siap." },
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
        "**Budi**",
        "",
        "- [x] Kirim memo (tenggat: Jumat) (00:12)",
        "",
        "## Keputusan",
        "",
        "- Pakai limit baru (00:05)",
        "",
        "## Transkrip",
        "",
        "**Sari** · 00:00",
        "",
        "Halo. Kita mulai.",
        "",
        "**Budi** · 00:05",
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
    assert.equal(exportFilename("Review jadwal rilis, Tim Produk / Ops"), "review-jadwal-rilis-tim-produk-ops.md");
    assert.equal(exportFilename("Rapat café ☕"), "rapat-cafe.md");
    assert.equal(exportFilename("???"), "meeting.md");
  });
});
