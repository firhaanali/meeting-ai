import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { groupTasksByOwner, taskKey } from "@/lib/action-items";
import { regexReplacement, wordPattern } from "@/lib/correction";
import { likePattern, normalizeQuery, snippet } from "@/lib/search";
import { summaryText, type ViewSummary } from "@/lib/summary-text";

describe("wordPattern", () => {
  it("adds word boundaries only next to word characters", () => {
    assert.equal(wordPattern("kepeai"), "\\mkepeai\\M");
    assert.equal(wordPattern("C++"), "\\mC\\+\\+");
    assert.equal(wordPattern("(KPI)"), "\\(KPI\\)");
  });

  it("escapes regex metacharacters", () => {
    assert.equal(wordPattern("a.b"), "\\ma\\.b\\M");
  });

  it("escapes backslashes in the replacement", () => {
    assert.equal(regexReplacement("a\\1"), "a\\\\1");
  });
});

describe("search helpers", () => {
  it("normalizes whitespace and takes the first value", () => {
    assert.equal(normalizeQuery("  jadwal   rilis "), "jadwal rilis");
    assert.equal(normalizeQuery(["KPI", "x"]), "KPI");
    assert.equal(normalizeQuery(undefined), "");
  });

  it("escapes LIKE wildcards", () => {
    assert.equal(likePattern("50%_a\\b"), "%50\\%\\_a\\\\b%");
  });

  it("cuts a window around the first case-insensitive match", () => {
    const text = `${"x".repeat(100)} masuk ke KPI juga ${"y".repeat(100)}`;
    const s = snippet(text, "kpi", 10);
    assert.equal(s.match, "KPI");
    assert.ok(s.before.startsWith("…"));
    assert.ok(s.after.endsWith("…"));
    assert.equal(s.before.length, 11);
  });
});

describe("taskKey", () => {
  it("ignores case and spacing", () => {
    assert.equal(taskKey("  Kirim   Memo ke Grup "), taskKey("kirim memo ke grup"));
  });
});

describe("summaryText", () => {
  it("renders WhatsApp markup with action items grouped by owner", () => {
    const summary: ViewSummary = {
      overview: "Membahas jadwal rilis.",
      keyPoints: [{ text: "Jadwal rilis", refMs: 0 }],
      decisions: [],
      actionItems: [
        { text: "Cek data", owner: null, due: null, refMs: 0, done: false },
        { text: "Kirim memo", owner: "Budi", due: "Jumat", refMs: 0, done: true },
      ],
      openQuestions: [],
    };
    assert.equal(
      summaryText("Rencana rilis", "Rabu, 9 Desember 2026", summary),
      [
        "*Rencana rilis*",
        "Rabu, 9 Desember 2026",
        "",
        "Membahas jadwal rilis.",
        "",
        "*Action item*",
        "_Budi_",
        "☑ Kirim memo (tenggat: Jumat)",
        "_Belum ada PIC_",
        "☐ Cek data",
        "",
        "*Poin penting*",
        "• Jadwal rilis",
      ].join("\n"),
    );
  });
});

describe("groupTasksByOwner", () => {
  const task = (owner: string | null, text: string) => ({
    meetingId: "m",
    meetingTitle: "Meeting",
    meetingDate: "9 Des",
    seq: 1,
    task: text,
    owner,
    due: null,
    done: false,
  });

  it("merges unconfirmed matches with the confirmed name and puts unassigned last", () => {
    const groups = groupTasksByOwner([task(null, "a"), task("Sari?", "b"), task("sari", "c"), task("Budi", "d")]);
    assert.deepEqual(
      groups.map((g) => [g.owner, g.items.length]),
      [
        ["sari", 2],
        ["Budi", 1],
        [null, 1],
      ],
    );
  });

  it("keeps the question mark when no confirmed name exists", () => {
    assert.equal(groupTasksByOwner([task("Sari?", "a")])[0].owner, "Sari?");
  });
});
