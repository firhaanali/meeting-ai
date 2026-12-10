import { desc, eq } from "drizzle-orm";
import { Suspense } from "react";
import { Header } from "@/components/header";
import { TaskBoard, type TaskItem } from "@/components/task-board";
import { taskKey } from "@/lib/action-items";
import { requireUser } from "@/lib/auth";
import { getDb, t } from "@/lib/db";
import type { Summary } from "@/lib/summarizer";

export default function TasksPage() {
  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <div className="max-w-4xl space-y-8">
          <div className="space-y-2">
            <h1 className="text-[28px] font-medium leading-tight">Tugas</h1>
            <p className="max-w-[60ch] text-[15px] text-fg2">
              Action item dari semua meeting, dikelompokkan per orang. Centang yang sudah dikerjakan
            </p>
          </div>
          <Suspense fallback={<p className="text-sm text-fg3">Memuat…</p>}>
            <TaskList />
          </Suspense>
        </div>
      </main>
    </>
  );
}

async function TaskList() {
  await requireUser();
  const db = getDb();
  const [latest, completed] = await Promise.all([
    db
      .selectDistinctOn([t.summaries.meetingId], {
        meetingId: t.summaries.meetingId,
        content: t.summaries.content,
        title: t.meetings.title,
        recordedAt: t.meetings.recordedAt,
        createdAt: t.meetings.createdAt,
      })
      .from(t.summaries)
      .innerJoin(t.meetings, eq(t.summaries.meetingId, t.meetings.id))
      .orderBy(t.summaries.meetingId, desc(t.summaries.version)),
    db.select().from(t.completedActionItems),
  ]);

  const done = new Set(completed.map((c) => `${c.meetingId}:${c.taskKey}`));
  const meetingsByDate = latest.sort(
    (a, b) => (b.recordedAt ?? b.createdAt).getTime() - (a.recordedAt ?? a.createdAt).getTime(),
  );
  const items: TaskItem[] = meetingsByDate.flatMap((m) =>
    (m.content as Summary).action_items.map((i) => ({
      meetingId: m.meetingId,
      meetingTitle: m.title,
      meetingDate: (m.recordedAt ?? m.createdAt).toLocaleDateString("id-ID", {
        timeZone: "Asia/Jakarta",
        day: "numeric",
        month: "short",
      }),
      seq: i.segment_id,
      task: i.task,
      owner: i.owner?.trim() || null,
      due: i.due || null,
      done: done.has(`${m.meetingId}:${taskKey(i.task)}`),
    })),
  );

  if (items.length === 0) return <p className="text-sm text-fg3">Belum ada action item dari meeting mana pun</p>;
  return <TaskBoard items={items} />;
}
