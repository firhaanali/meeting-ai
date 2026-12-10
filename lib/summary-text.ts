import { taskKey } from "@/lib/action-items";
import type { Summary } from "@/lib/summarizer";

export type Item = { text: string; refMs: number };
export type ViewSummary = {
  overview: string;
  keyPoints: Item[];
  decisions: Item[];
  actionItems: (Item & { owner: string | null; due: string | null; done: boolean })[];
  openQuestions: Item[];
};

export function groupByOwner(items: ViewSummary["actionItems"]) {
  const groups = new Map<string | null, ViewSummary["actionItems"]>();
  for (const item of items) groups.set(item.owner, [...(groups.get(item.owner) ?? []), item]);
  return [...groups.entries()].sort(([a, x], [b, y]) => (a === null ? 1 : b === null ? -1 : y.length - x.length));
}

// WhatsApp-style markup (*bold*) that still reads fine when pasted into email.
export function summaryText(title: string, dateLabel: string, summary: ViewSummary) {
  const lines = [`*${title}*`, dateLabel, "", summary.overview];
  const section = (heading: string, items: string[]) => {
    if (items.length) lines.push("", `*${heading}*`, ...items.map((i) => `• ${i}`));
  };
  if (summary.actionItems.length) {
    lines.push("", "*Action item*");
    for (const [owner, items] of groupByOwner(summary.actionItems)) {
      lines.push(`_${owner ?? "Belum ada PIC"}_`);
      for (const i of items) lines.push(`${i.done ? "☑" : "☐"} ${i.text}${i.due ? ` (tenggat: ${i.due})` : ""}`);
    }
  }
  section("Keputusan", summary.decisions.map((i) => i.text));
  section("Poin penting", summary.keyPoints.map((i) => i.text));
  section("Pertanyaan terbuka", summary.openQuestions.map((i) => i.text));
  return lines.join("\n");
}

export function toViewSummary(content: Summary, startBySeq: Map<number, number>, doneKeys: Set<string>): ViewSummary {
  const at = (segmentId: number) => startBySeq.get(segmentId) ?? 0;
  return {
    overview: content.overview,
    keyPoints: content.key_points.map((i) => ({ text: i.text, refMs: at(i.segment_id) })),
    decisions: content.decisions.map((i) => ({ text: i.text, refMs: at(i.segment_id) })),
    actionItems: content.action_items.map((i) => ({
      text: i.task,
      owner: i.owner || null,
      due: i.due || null,
      refMs: at(i.segment_id),
      done: doneKeys.has(taskKey(i.task)),
    })),
    openQuestions: content.open_questions.map((i) => ({ text: i.text, refMs: at(i.segment_id) })),
  };
}
