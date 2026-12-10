import { asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { isAuthorized } from "@/lib/auth";
import { getDb, t } from "@/lib/db";
import { exportFilename, meetingMarkdown } from "@/lib/markdown-export";
import type { Summary } from "@/lib/summarizer";
import { toViewSummary } from "@/lib/summary-text";
import { speakerDisplayName } from "@/lib/transcript";

export async function GET(req: Request, { params }: RouteContext<"/api/meetings/[id]/export">) {
  if (!(await isAuthorized(req))) return new Response("Unauthorized", { status: 401 });
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return new Response("Not found", { status: 404 });

  const db = getDb();
  const [meeting] = await db.select().from(t.meetings).where(eq(t.meetings.id, id)).limit(1);
  if (!meeting) return new Response("Not found", { status: 404 });

  const [rows, [summaryRow], completed] = await Promise.all([
    db
      .select({
        seq: t.transcriptSegments.seq,
        startMs: t.transcriptSegments.startMs,
        text: t.transcriptSegments.text,
        displayIndex: t.meetingSpeakers.displayIndex,
        matchStatus: t.meetingSpeakers.matchStatus,
        personName: t.persons.name,
      })
      .from(t.transcriptSegments)
      .leftJoin(t.meetingSpeakers, eq(t.transcriptSegments.meetingSpeakerId, t.meetingSpeakers.id))
      .leftJoin(t.persons, eq(t.meetingSpeakers.personId, t.persons.id))
      .where(eq(t.transcriptSegments.meetingId, id))
      .orderBy(asc(t.transcriptSegments.seq)),
    db
      .select({ content: t.summaries.content })
      .from(t.summaries)
      .where(eq(t.summaries.meetingId, id))
      .orderBy(desc(t.summaries.version))
      .limit(1),
    db
      .select({ taskKey: t.completedActionItems.taskKey })
      .from(t.completedActionItems)
      .where(eq(t.completedActionItems.meetingId, id)),
  ]);

  const content = summaryRow?.content as Summary | undefined;
  const markdown = meetingMarkdown({
    title: meeting.title,
    dateLabel:
      meeting.recordedAt?.toLocaleString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "full", timeStyle: "short" }) ??
      "",
    durationMs: meeting.durationMs,
    summary: content
      ? toViewSummary(content, new Map(rows.map((r) => [r.seq, r.startMs])), new Set(completed.map((c) => c.taskKey)))
      : null,
    segments: rows.map((r) => ({
      startMs: r.startMs,
      text: r.text,
      speakerName: speakerDisplayName({ displayIndex: r.displayIndex ?? 0, personName: r.personName, matchStatus: r.matchStatus }),
    })),
  });

  return new Response(markdown, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="${exportFilename(meeting.title)}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
