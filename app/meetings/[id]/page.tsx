import { asc, count, desc, eq } from "drizzle-orm";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { retryMeetingAction } from "@/app/actions";
import { AutoRefresh } from "@/components/auto-refresh";
import { DeleteMeetingButton } from "@/components/delete-meeting-button";
import { Header } from "@/components/header";
import { MeetingView, type ViewSegment, type ViewSpeaker } from "@/components/meeting-view";
import { StatusBadge } from "@/components/status";
import { buttonSecondary } from "@/components/ui";
import { taskKey } from "@/lib/action-items";
import { requireUser } from "@/lib/auth";
import { audioRetentionDays } from "@/lib/blob";
import { stepLabel } from "@/lib/status";
import type { ViewSummary } from "@/lib/summary-text";
import { getDb, t } from "@/lib/db";
import type { Summary } from "@/lib/summarizer";
import { formatClock, speakerDisplayName } from "@/lib/transcript";

export default function MeetingPage({ params }: PageProps<"/meetings/[id]">) {
  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-40 pt-6 sm:px-6">
        <Link
          href="/"
          className="-ml-2 inline-flex h-8 items-center gap-2 rounded-lg px-2 text-[13px] text-fg2 transition-colors duration-150 hover:bg-raised hover:text-fg"
        >
          <ArrowLeft size={16} strokeWidth={1.5} />
          Semua meeting
        </Link>
        <Suspense fallback={<p className="mt-6 text-sm text-fg3">Memuat…</p>}>
          <MeetingDetail params={params} />
        </Suspense>
      </main>
    </>
  );
}

async function MeetingDetail({ params }: { params: PageProps<"/meetings/[id]">["params"] }) {
  await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = getDb();

  const [meeting] = await db.select().from(t.meetings).where(eq(t.meetings.id, id)).limit(1);
  if (!meeting) notFound();

  const [rows, [summaryRow], speakerRows, personRows, [audio], completed] = await Promise.all([
    db
      .select({
        seq: t.transcriptSegments.seq,
        startMs: t.transcriptSegments.startMs,
        endMs: t.transcriptSegments.endMs,
        text: t.transcriptSegments.text,
        speakerId: t.meetingSpeakers.id,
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
      .select({
        id: t.meetingSpeakers.id,
        displayIndex: t.meetingSpeakers.displayIndex,
        matchStatus: t.meetingSpeakers.matchStatus,
        personName: t.persons.name,
        segmentCount: count(t.transcriptSegments.id),
      })
      .from(t.meetingSpeakers)
      .leftJoin(t.persons, eq(t.meetingSpeakers.personId, t.persons.id))
      .leftJoin(t.transcriptSegments, eq(t.transcriptSegments.meetingSpeakerId, t.meetingSpeakers.id))
      .where(eq(t.meetingSpeakers.meetingId, id))
      .groupBy(t.meetingSpeakers.id, t.persons.name)
      .orderBy(asc(t.meetingSpeakers.displayIndex)),
    db.select({ name: t.persons.name }).from(t.persons).orderBy(asc(t.persons.name)),
    db
      .select({ createdAt: t.audioFiles.createdAt })
      .from(t.audioFiles)
      .where(eq(t.audioFiles.meetingId, id))
      .limit(1),
    db
      .select({ taskKey: t.completedActionItems.taskKey })
      .from(t.completedActionItems)
      .where(eq(t.completedActionItems.meetingId, id)),
  ]);
  const doneKeys = new Set(completed.map((c) => c.taskKey));

  // Longest segments are the clearest voice samples for identifying a speaker.
  const samplesBySpeaker = new Map<string, ViewSpeaker["samples"]>();
  for (const r of [...rows].sort((a, b) => b.endMs - b.startMs - (a.endMs - a.startMs))) {
    if (!r.speakerId) continue;
    const list = samplesBySpeaker.get(r.speakerId) ?? [];
    if (list.length < 3) list.push({ startMs: r.startMs, endMs: r.endMs, text: r.text });
    samplesBySpeaker.set(r.speakerId, list);
  }
  const speakers: ViewSpeaker[] = speakerRows
    .map((s) => ({
      id: s.id,
      index: s.displayIndex,
      name: speakerDisplayName(s),
      named: Boolean(s.personName),
      status: s.matchStatus,
      segmentCount: s.segmentCount,
      samples: samplesBySpeaker.get(s.id) ?? [],
    }))
    .sort((a, b) => b.segmentCount - a.segmentCount);

  // Colors follow talk-time rank in this meeting, not the vendor's cluster number.
  const colorRank = new Map(speakers.map((s, i) => [s.id, i + 1]));
  for (const s of speakers) s.index = colorRank.get(s.id)!;

  const segments: ViewSegment[] = rows.map((r) => ({
    seq: r.seq,
    startMs: r.startMs,
    endMs: r.endMs,
    text: r.text,
    speakerId: r.speakerId ?? "",
    speakerIndex: colorRank.get(r.speakerId ?? "") ?? 0,
    speakerName: speakerDisplayName({
      displayIndex: r.displayIndex ?? 0,
      personName: r.personName,
      matchStatus: r.matchStatus,
    }),
  }));

  const startBySeq = new Map(segments.map((s) => [s.seq, s.startMs]));
  const at = (segmentId: number) => startBySeq.get(segmentId) ?? 0;
  const content = summaryRow?.content as Summary | undefined;
  const summary: ViewSummary | null = content
    ? {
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
      }
    : null;

  const inProgress = meeting.status === "processing" || meeting.status === "uploaded";
  const lastEndMs = segments.at(-1)?.endMs ?? 0;
  const visibleSpeakers = speakers.filter((s) => s.status !== "ignored").length;
  const dateLabel =
    meeting.recordedAt?.toLocaleString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "full", timeStyle: "short" }) ??
    "";
  const audioUntil = audio
    ? new Date(audio.createdAt.getTime() + audioRetentionDays() * 86_400_000).toLocaleDateString("id-ID", {
        timeZone: "Asia/Jakarta",
        dateStyle: "medium",
      })
    : null;

  return (
    <div className="mt-4">
      {inProgress && <AutoRefresh />}
      <div className="max-w-3xl space-y-3">
        <div className="flex items-start justify-between gap-4">
          <h1 className="min-w-0 text-balance break-words text-[28px] font-medium leading-tight">{meeting.title}</h1>
          <DeleteMeetingButton meetingId={meeting.id} title={meeting.title} />
        </div>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-fg2">
          <span>{dateLabel}</span>
          {meeting.durationMs ? (
            <span className="font-mono tabular-nums">{formatClock(meeting.durationMs)}</span>
          ) : null}
          {visibleSpeakers > 0 && <span>{visibleSpeakers} pembicara</span>}
          {meeting.status !== "done" && <StatusBadge status={meeting.status} step={meeting.currentStep} />}
          {meeting.status === "done" && (
            <span className="text-fg3">
              {audioUntil ? `Audio disimpan sampai ${audioUntil}` : "Audio sudah dihapus, transkrip tetap tersimpan"}
            </span>
          )}
        </p>
      </div>

      {inProgress && (
        <p className="mt-6 max-w-3xl rounded-xl border border-line bg-card px-4 py-3 text-sm text-fg2">
          {stepLabel(meeting.currentStep)}… Halaman ini diperbarui otomatis
        </p>
      )}

      {meeting.status === "failed" && (
        <form
          action={retryMeetingAction.bind(null, meeting.id)}
          className="mt-6 flex max-w-3xl items-center justify-between gap-3 rounded-xl border border-line bg-card px-4 py-3 text-sm"
        >
          <span className="text-negative">
            Gagal di tahap “{stepLabel(meeting.currentStep)}”: {meeting.error}
          </span>
          <button className={buttonSecondary}>Coba lagi</button>
        </form>
      )}

      <MeetingView
        meetingId={meeting.id}
        title={meeting.title}
        dateLabel={dateLabel}
        hasAudio={Boolean(audio)}
        durationMs={meeting.durationMs ?? lastEndMs}
        canRegenerate={meeting.status === "done" || meeting.status === "failed"}
        summary={summary}
        segments={segments}
        speakers={speakers}
        knownNames={personRows.map((p) => p.name)}
      />
    </div>
  );
}
