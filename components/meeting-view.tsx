"use client";

import { Check, Copy, Pencil, RefreshCw } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { regenerateSummaryAction, setSegmentSpeakerAction, setSegmentTextAction } from "@/app/actions";
import { CorrectionPanel } from "@/components/correction-panel";
import { SpeakerPanel } from "@/components/speaker-panel";
import { TaskCheckbox } from "@/components/task-checkbox";
import { buttonGhost, buttonPrimary, buttonSecondary, buttonSmall, card, speakerColor } from "@/components/ui";

export type ViewSegment = {
  seq: number;
  startMs: number;
  endMs: number;
  text: string;
  speakerId: string;
  speakerIndex: number;
  speakerName: string;
};
export type ViewSpeaker = {
  id: string;
  index: number;
  name: string;
  named: boolean;
  status: "auto" | "suggested" | "confirmed" | "unknown" | "ignored";
  segmentCount: number;
  samples: { startMs: number; endMs: number; text: string }[];
};
type Item = { text: string; refMs: number };
export type ViewSummary = {
  overview: string;
  keyPoints: Item[];
  decisions: Item[];
  actionItems: (Item & { owner: string | null; due: string | null; done: boolean })[];
  openQuestions: Item[];
};

export function clock(ms: number) {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const mm = String(Math.floor((total % 3600) / 60)).padStart(2, "0");
  const ss = String(total % 60).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

function TimeChip({ ms, onSeek }: { ms: number; onSeek?: (ms: number) => void }) {
  if (!onSeek) {
    return (
      <span className="mt-px inline-flex h-6 shrink-0 items-center px-1.5 font-mono text-xs tabular-nums text-fg3">
        {clock(ms)}
      </span>
    );
  }
  return (
    <button
      onClick={() => onSeek(ms)}
      className="mt-px inline-flex h-6 shrink-0 items-center rounded-md bg-raised px-1.5 font-mono text-xs tabular-nums text-fg2 transition-colors duration-150 hover:bg-accent-soft hover:text-accent"
      aria-label={`Putar dari ${clock(ms)}`}
    >
      {clock(ms)}
    </button>
  );
}

export function MeetingView({
  meetingId,
  title,
  dateLabel,
  hasAudio,
  durationMs,
  canRegenerate,
  summary,
  segments,
  speakers,
  knownNames,
}: {
  meetingId: string;
  title: string;
  dateLabel: string;
  hasAudio: boolean;
  durationMs: number;
  canRegenerate: boolean;
  summary: ViewSummary | null;
  segments: ViewSegment[];
  speakers: ViewSpeaker[];
  knownNames: string[];
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const stopAtMs = useRef<number | null>(null);
  const [currentMs, setCurrentMs] = useState(0);
  const [pending, startTransition] = useTransition();

  function seek(ms: number, untilMs: number | null = null) {
    const audio = audioRef.current;
    if (!audio) return;
    stopAtMs.current = untilMs;
    audio.currentTime = ms / 1000;
    void audio.play();
  }

  function onTimeUpdate(audio: HTMLAudioElement) {
    const ms = audio.currentTime * 1000;
    setCurrentMs(ms);
    if (stopAtMs.current !== null && ms >= stopAtMs.current) {
      stopAtMs.current = null;
      audio.pause();
    }
  }

  const hasContent = segments.length > 0 || summary;
  const onSeek = hasAudio ? seek : undefined;

  return (
    <>
      {hasContent && (
        <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-12">
          <div className="space-y-10 lg:col-start-1">
            {summary ? (
              <SummaryView
                meetingId={meetingId}
                title={title}
                dateLabel={dateLabel}
                summary={summary}
                speakers={speakers}
                onSeek={onSeek}
              />
            ) : (
              <p className="text-sm text-fg3">Rangkuman belum tersedia</p>
            )}
          </div>

          <aside className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <div className="space-y-4 lg:sticky lg:top-6 lg:max-h-[calc(100dvh-180px)] lg:overflow-y-auto">
              {speakers.length > 0 && (
                <SpeakerPanel
                  meetingId={meetingId}
                  speakers={speakers}
                  knownNames={knownNames}
                  onListen={onSeek}
                />
              )}
              {segments.length > 0 && <CorrectionPanel meetingId={meetingId} />}
              {canRegenerate && (
                <div className={`${card} space-y-3 p-4`}>
                  <p className="text-[13px] text-fg2">
                    Setelah mengganti nama atau memperbaiki teks, buat ulang rangkuman agar ikut berubah
                  </p>
                  <button
                    disabled={pending}
                    onClick={() => startTransition(() => regenerateSummaryAction(meetingId))}
                    className={`${buttonSecondary} ${buttonSmall} w-full`}
                  >
                    <RefreshCw size={16} strokeWidth={1.5} className={pending ? "animate-spin" : ""} />
                    Buat ulang rangkuman
                  </button>
                </div>
              )}
            </div>
          </aside>

          {segments.length > 0 && (
            <Transcript
              meetingId={meetingId}
              segments={segments}
              speakers={speakers}
              currentMs={currentMs}
              onSeek={onSeek}
            />
          )}
        </div>
      )}

      {hasAudio && (
        <PlayerBar
        meetingId={meetingId}
        audioRef={audioRef}
        durationMs={durationMs}
        currentMs={currentMs}
        segments={segments}
          onTimeUpdate={onTimeUpdate}
          onSeek={seek}
        />
      )}
    </>
  );
}

function SectionTitle({ children, count }: { children: React.ReactNode; count?: number }) {
  return (
    <h2 className="mb-3 flex items-baseline gap-2 text-[13px] font-medium text-fg2">
      {children}
      {count !== undefined && <span className="font-mono text-xs tabular-nums text-fg3">{count}</span>}
    </h2>
  );
}

function groupByOwner(items: ViewSummary["actionItems"]) {
  const groups = new Map<string | null, ViewSummary["actionItems"]>();
  for (const item of items) groups.set(item.owner, [...(groups.get(item.owner) ?? []), item]);
  return [...groups.entries()].sort(([a, x], [b, y]) => (a === null ? 1 : b === null ? -1 : y.length - x.length));
}

// WhatsApp-style markup (*bold*) that still reads fine when pasted into email.
function summaryText(title: string, dateLabel: string, summary: ViewSummary) {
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

function CopySummaryButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className={`${buttonGhost} text-[13px]`}
    >
      {copied ? <Check size={16} strokeWidth={1.5} /> : <Copy size={16} strokeWidth={1.5} />}
      {copied ? "Tersalin" : "Salin rangkuman"}
    </button>
  );
}

function ItemList({ items, onSeek }: { items: Item[]; onSeek?: (ms: number) => void }) {
  return (
    <ul className="space-y-3">
      {items.map((item, i) => (
        <li key={i} className="flex gap-3">
          <TimeChip ms={item.refMs} onSeek={onSeek} />
          <span className="text-[15px] leading-6">{item.text}</span>
        </li>
      ))}
    </ul>
  );
}

function SummaryView({
  meetingId,
  title,
  dateLabel,
  summary,
  speakers,
  onSeek,
}: {
  meetingId: string;
  title: string;
  dateLabel: string;
  summary: ViewSummary;
  speakers: ViewSpeaker[];
  onSeek?: (ms: number) => void;
}) {
  const colorByName = new Map(
    speakers.filter((s) => s.named).map((s) => [s.name.replace(/\?$/, ""), speakerColor(s.index)]),
  );

  const ordered = groupByOwner(summary.actionItems);

  return (
    <>
      <section>
        <div className="flex items-start justify-between gap-3">
          <SectionTitle>Ringkasan</SectionTitle>
          <div className="-mr-2 -mt-1.5">
            <CopySummaryButton text={summaryText(title, dateLabel, summary)} />
          </div>
        </div>
        <p className="max-w-[68ch] text-base leading-7">{summary.overview}</p>
      </section>

      {summary.actionItems.length > 0 && (
        <section>
          <SectionTitle count={summary.actionItems.length}>Action item</SectionTitle>
          <div className="space-y-3">
            {ordered.map(([owner, items]) => (
              <div key={owner ?? "_none"} className={`${card} overflow-hidden`}>
                <div className="flex items-center gap-2 border-b border-line px-4 py-3">
                  {owner ? (
                    <span
                      className="size-2 rounded-full"
                      style={{ background: colorByName.get(owner) ?? "var(--fg3)" }}
                    />
                  ) : (
                    <span className="size-2 rounded-full border border-fg3" />
                  )}
                  <span className={`text-sm font-medium ${owner ? "" : "text-fg2"}`}>{owner ?? "Belum ada PIC"}</span>
                  <span className="font-mono text-xs tabular-nums text-fg3">{items.length}</span>
                </div>
                <ul className="divide-y divide-line">
                  {items.map((item, i) => (
                    <li key={i} className="flex gap-3 px-4 py-3">
                      <TaskCheckbox meetingId={meetingId} task={item.text} done={item.done} />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className={`text-[15px] leading-6 ${item.done ? "text-fg3 line-through" : ""}`}>
                          {item.text}
                        </p>
                        {item.due && <p className="text-[13px] text-fg3">Tenggat: {item.due}</p>}
                      </div>
                      <TimeChip ms={item.refMs} onSeek={onSeek} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}

      {summary.decisions.length > 0 && (
        <section>
          <SectionTitle count={summary.decisions.length}>Keputusan</SectionTitle>
          <ItemList items={summary.decisions} onSeek={onSeek} />
        </section>
      )}

      {summary.keyPoints.length > 0 && (
        <section>
          <SectionTitle count={summary.keyPoints.length}>Poin penting</SectionTitle>
          <ItemList items={summary.keyPoints} onSeek={onSeek} />
        </section>
      )}

      {summary.openQuestions.length > 0 && (
        <section>
          <SectionTitle count={summary.openQuestions.length}>Pertanyaan terbuka</SectionTitle>
          <ItemList items={summary.openQuestions} onSeek={onSeek} />
        </section>
      )}
    </>
  );
}

function Transcript({
  meetingId,
  segments,
  speakers,
  currentMs,
  onSeek,
}: {
  meetingId: string;
  segments: ViewSegment[];
  speakers: ViewSpeaker[];
  currentMs: number;
  onSeek?: (ms: number) => void;
}) {
  const [editingSpeakerSeq, setEditingSpeakerSeq] = useState<number | null>(null);
  const [editingTextSeq, setEditingTextSeq] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();

  let activeSeq = -1;
  for (const s of segments) {
    if (s.startMs <= currentMs) activeSeq = s.seq;
    else break;
  }

  return (
    <section className="lg:col-start-1">
      <SectionTitle count={segments.length}>Transkrip</SectionTitle>
      <p className="mb-4 text-[13px] text-fg3">
        {onSeek ? "Klik waktu untuk memutar. " : ""}Ikon pensil untuk memperbaiki teks atau pembicara satu kalimat
      </p>
      <ol>
        {segments.map((s, i) => {
          const newSpeaker = i === 0 || segments[i - 1].speakerId !== s.speakerId;
          const ignored = s.speakerName === "Tidak jelas";
          return (
            <li key={s.seq} className={newSpeaker && i > 0 ? "mt-4" : ""}>
              {newSpeaker && (
                <div className="pb-0.5 pl-[84px]">
                  {editingSpeakerSeq === s.seq ? (
                    <select
                      autoFocus
                      defaultValue={s.speakerId}
                      disabled={pending}
                      onBlur={() => setEditingSpeakerSeq(null)}
                      onChange={(e) => {
                        const speakerId = e.target.value;
                        setEditingSpeakerSeq(null);
                        startTransition(() => setSegmentSpeakerAction(meetingId, s.seq, speakerId));
                      }}
                      className="h-7 rounded-md border border-line bg-card px-1 text-[13px]"
                    >
                      {speakers.map((sp) => (
                        <option key={sp.id} value={sp.id}>
                          {sp.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <button
                      onClick={() => setEditingSpeakerSeq(s.seq)}
                      className="block text-[13px] font-medium hover:underline"
                      style={{ color: ignored ? "var(--fg3)" : speakerColor(s.speakerIndex) }}
                    >
                      {s.speakerName}
                    </button>
                  )}
                </div>
              )}
              <div
                id={`seg-${s.seq}`}
                className={`group relative flex scroll-mt-24 gap-3 rounded-lg px-2 py-1.5 pr-10 transition-colors duration-150 target:bg-accent-soft ${
                  s.seq === activeSeq ? "bg-raised" : ""
                }`}
              >
                <span className="w-16 shrink-0">
                  <TimeChip ms={s.startMs} onSeek={onSeek} />
                </span>
                <div className="min-w-0 flex-1">
                  {editingTextSeq === s.seq ? (
                    <SegmentEditor
                      text={s.text}
                      speakerId={s.speakerId}
                      speakers={speakers}
                      pending={pending}
                      onCancel={() => setEditingTextSeq(null)}
                      onSave={(text, speakerId) => {
                        setEditingTextSeq(null);
                        startTransition(async () => {
                          if (text !== s.text) await setSegmentTextAction(meetingId, s.seq, text);
                          if (speakerId !== s.speakerId) await setSegmentSpeakerAction(meetingId, s.seq, speakerId);
                        });
                      }}
                    />
                  ) : (
                    <p className="text-[15px] leading-6">{s.text}</p>
                  )}
                </div>
                {editingTextSeq !== s.seq && (
                  <button
                    onClick={() => setEditingTextSeq(s.seq)}
                    aria-label="Perbaiki kalimat"
                    className="absolute right-2 top-1.5 inline-flex size-6 items-center justify-center rounded-md text-fg3 opacity-0 transition-opacity duration-150 hover:bg-raised hover:text-fg focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-60"
                  >
                    <Pencil size={14} strokeWidth={1.5} />
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function SegmentEditor({
  text,
  speakerId,
  speakers,
  pending,
  onSave,
  onCancel,
}: {
  text: string;
  speakerId: string;
  speakers: ViewSpeaker[];
  pending: boolean;
  onSave: (text: string, speakerId: string) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(text);
  const [speaker, setSpeaker] = useState(speakerId);
  const save = () => (value.trim() && (value !== text || speaker !== speakerId) ? onSave(value, speaker) : onCancel());
  return (
    <div className="space-y-2">
      <textarea
        autoFocus
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") onCancel();
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) save();
        }}
        rows={Math.min(6, Math.ceil(value.length / 70) + 1)}
        className="w-full rounded-lg border border-accent bg-card px-3 py-2 text-[15px] leading-6 outline-none"
      />
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={speaker}
          onChange={(e) => setSpeaker(e.target.value)}
          aria-label="Pembicara"
          className="h-8 rounded-lg border border-line bg-card px-2 text-[13px]"
        >
          {speakers.map((sp) => (
            <option key={sp.id} value={sp.id}>
              {sp.name}
            </option>
          ))}
        </select>
        <button disabled={pending} onClick={save} className={`${buttonPrimary} ${buttonSmall}`}>
          Simpan
        </button>
        <button onClick={onCancel} className={buttonGhost}>
          Batal
        </button>
      </div>
    </div>
  );
}

function PlayerBar({
  meetingId,
  audioRef,
  durationMs,
  currentMs,
  segments,
  onTimeUpdate,
  onSeek,
}: {
  meetingId: string;
  audioRef: React.RefObject<HTMLAudioElement | null>;
  durationMs: number;
  currentMs: number;
  segments: ViewSegment[];
  onTimeUpdate: (audio: HTMLAudioElement) => void;
  onSeek: (ms: number) => void;
}) {
  // One lane per speaker, busiest on top; consecutive turns closer than 2s merge into one block.
  const lanes = new Map<
    string,
    { index: number; name: string; talkMs: number; blocks: { startMs: number; endMs: number }[] }
  >();
  for (const s of segments) {
    const lane = lanes.get(s.speakerId) ?? { index: s.speakerIndex, name: s.speakerName, talkMs: 0, blocks: [] };
    const last = lane.blocks.at(-1);
    if (last && s.startMs - last.endMs < 2000) last.endMs = s.endMs;
    else lane.blocks.push({ startMs: s.startMs, endMs: s.endMs });
    lane.talkMs += s.endMs - s.startMs;
    lanes.set(s.speakerId, lane);
  }
  const ordered = [...lanes.values()].sort((a, b) => b.talkMs - a.talkMs);
  const pct = (ms: number) => `${(ms / Math.max(durationMs, 1)) * 100}%`;

  return (
    <div className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-card pb-[max(12px,env(safe-area-inset-bottom))] pt-3">
      <div className="mx-auto w-full max-w-6xl space-y-2 px-4 sm:px-6">
        {ordered.length > 0 && durationMs > 0 && (
          <div
            role="slider"
            aria-label="Garis waktu pembicara"
            aria-valuemin={0}
            aria-valuemax={durationMs}
            aria-valuenow={Math.round(currentMs)}
            tabIndex={-1}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              onSeek(((e.clientX - rect.left) / rect.width) * durationMs);
            }}
            className="relative cursor-pointer space-y-0.5 py-1"
          >
            {ordered.map((lane) => (
              <div key={lane.name} title={lane.name} className="relative h-1 rounded-full bg-raised">
                {lane.blocks.map((b, i) => (
                  <span
                    key={i}
                    className="absolute inset-y-0 rounded-full"
                    style={{
                      left: pct(b.startMs),
                      width: `max(2px, ${pct(b.endMs - b.startMs)})`,
                      background: lane.name === "Tidak jelas" ? "var(--fg3)" : speakerColor(lane.index),
                    }}
                  />
                ))}
              </div>
            ))}
            <span className="absolute inset-y-0 w-0.5 rounded-full bg-fg" style={{ left: pct(currentMs) }} />
          </div>
        )}
        <audio
          ref={audioRef}
          controls
          preload="metadata"
          src={`/api/meetings/${meetingId}/audio`}
          onTimeUpdate={(e) => onTimeUpdate(e.currentTarget)}
          className="block h-10 w-full"
        />
      </div>
    </div>
  );
}
