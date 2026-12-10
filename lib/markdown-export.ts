import { groupByOwner, type ViewSummary } from "@/lib/summary-text";
import { formatClock } from "@/lib/transcript";

export type ExportSegment = { startMs: number; speakerName: string; text: string };

export function meetingMarkdown(meeting: {
  title: string;
  dateLabel: string;
  durationMs: number | null;
  summary: ViewSummary | null;
  segments: ExportSegment[];
}) {
  const { summary, segments } = meeting;
  const speakers = new Set(segments.map((s) => s.speakerName).filter((name) => name !== "Tidak jelas"));
  const meta = [meeting.dateLabel, meeting.durationMs ? formatClock(meeting.durationMs) : "", speakers.size ? `${speakers.size} pembicara` : ""];
  const lines = [`# ${meeting.title}`];
  if (meta.some(Boolean)) lines.push("", meta.filter(Boolean).join(" · "));

  const list = (heading: string, items: { text: string; refMs: number }[]) => {
    if (items.length) lines.push("", `## ${heading}`, "", ...items.map((i) => `- ${i.text} (${formatClock(i.refMs)})`));
  };
  if (summary) {
    lines.push("", "## Ringkasan", "", summary.overview);
    if (summary.actionItems.length) {
      lines.push("", "## Action item");
      for (const [owner, items] of groupByOwner(summary.actionItems)) {
        lines.push("", `**${owner ?? "Belum ada PIC"}**`, "");
        for (const i of items) {
          lines.push(`- [${i.done ? "x" : " "}] ${i.text}${i.due ? ` (tenggat: ${i.due})` : ""} (${formatClock(i.refMs)})`);
        }
      }
    }
    list("Keputusan", summary.decisions);
    list("Poin penting", summary.keyPoints);
    list("Pertanyaan terbuka", summary.openQuestions);
  }

  if (segments.length) {
    lines.push("", "## Transkrip");
    let previous: string | null = null;
    // Consecutive sentences from the same speaker become one paragraph.
    for (const s of segments) {
      if (s.speakerName !== previous) lines.push("", `**${s.speakerName}** · ${formatClock(s.startMs)}`, "", s.text);
      else lines[lines.length - 1] += ` ${s.text}`;
      previous = s.speakerName;
    }
  }
  return lines.join("\n") + "\n";
}

export function exportFilename(title: string) {
  const slug = title
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/, "");
  return `${slug || "meeting"}.md`;
}
