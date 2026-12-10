"use client";

import { ChevronDown, Play } from "lucide-react";
import { useState, useTransition } from "react";
import { assignSpeakerAction, confirmSpeakerAction, ignoreSpeakerAction, unassignSpeakerAction } from "@/app/actions";
import type { ViewSpeaker } from "@/components/meeting-view";
import { buttonGhost, buttonPrimary, buttonSecondary, buttonSmall, card, input, speakerColor } from "@/components/ui";

export function SpeakerPanel({
  meetingId,
  speakers,
  knownNames,
  onListen,
}: {
  meetingId: string;
  speakers: ViewSpeaker[];
  knownNames: string[];
  onListen?: (startMs: number, endMs: number) => void;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const run = (fn: () => Promise<void>) => startTransition(fn);
  const toConfirm = speakers.filter((s) => s.status === "suggested").length;

  return (
    <section className={`${card} overflow-hidden`}>
      <div className="space-y-1 border-b border-line px-4 py-3">
        <h2 className="flex items-baseline gap-2 text-sm font-medium">
          Pembicara
          <span className="font-mono text-xs tabular-nums text-fg3">{speakers.length}</span>
        </h2>
        <p className="text-[13px] text-fg3">
          {toConfirm > 0
            ? `${toConfirm} dikenali otomatis, perlu dikonfirmasi`
            : onListen
              ? "Klik pembicara untuk mendengar suaranya dan memberi nama"
              : "Klik pembicara untuk memberi nama"}
        </p>
      </div>
      <datalist id="known-names">
        {knownNames.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      <ul className="divide-y divide-line">
        {speakers.map((sp) => (
          <SpeakerRow
            key={sp.id}
            speaker={sp}
            open={openId === sp.id || sp.status === "suggested"}
            pending={pending}
            onToggle={() => setOpenId(openId === sp.id ? null : sp.id)}
            onListen={onListen}
            onAssign={(name) => run(() => assignSpeakerAction(meetingId, sp.id, name))}
            onUnassign={() => run(() => unassignSpeakerAction(meetingId, sp.id))}
            onConfirm={() => run(() => confirmSpeakerAction(meetingId, sp.id))}
            onIgnore={() => run(() => ignoreSpeakerAction(meetingId, sp.id))}
          />
        ))}
      </ul>
    </section>
  );
}

function SpeakerRow({
  speaker,
  open,
  pending,
  onToggle,
  onListen,
  onAssign,
  onUnassign,
  onConfirm,
  onIgnore,
}: {
  speaker: ViewSpeaker;
  open: boolean;
  pending: boolean;
  onToggle: () => void;
  onListen?: (startMs: number, endMs: number) => void;
  onAssign: (name: string) => void;
  onUnassign: () => void;
  onConfirm: () => void;
  onIgnore: () => void;
}) {
  const [name, setName] = useState("");
  const [sampleIndex, setSampleIndex] = useState<number | null>(null);
  const sample = sampleIndex === null ? null : speaker.samples[sampleIndex];
  const ignored = speaker.status === "ignored";
  const suggested = speaker.status === "suggested";

  function listen() {
    const next = sampleIndex === null ? 0 : (sampleIndex + 1) % speaker.samples.length;
    setSampleIndex(next);
    onListen?.(speaker.samples[next].startMs, speaker.samples[next].endMs);
  }

  return (
    <li>
      <button
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors duration-150 hover:bg-raised"
      >
        <span
          className="size-2 shrink-0 rounded-full"
          style={{ background: ignored ? "var(--fg3)" : speakerColor(speaker.index) }}
        />
        <span className={`min-w-0 flex-1 truncate text-sm ${speaker.named ? "font-medium" : "text-fg2"}`}>
          {speaker.name}
        </span>
        <span className="font-mono text-xs tabular-nums text-fg3">{speaker.segmentCount}</span>
        <ChevronDown
          size={16}
          strokeWidth={1.5}
          className={`text-fg3 transition-transform duration-150 ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div className="space-y-3 px-4 pb-4 pt-1">
          {suggested && (
            <div className="space-y-2 rounded-lg bg-accent-soft p-3">
              <p className="text-[13px]">
                Dikenali otomatis sebagai <span className="font-medium">{speaker.name.replace(/\?$/, "")}</span>. Benar?
              </p>
              <div className="flex gap-2">
                <button disabled={pending} onClick={onConfirm} className={`${buttonPrimary} ${buttonSmall}`}>
                  Benar
                </button>
                <button disabled={pending} onClick={onUnassign} className={`${buttonSecondary} ${buttonSmall}`}>
                  Bukan
                </button>
              </div>
            </div>
          )}

          {onListen && speaker.samples.length > 0 && (
            <div className="space-y-2">
              <button onClick={listen} className={`${buttonSecondary} ${buttonSmall}`}>
                <Play size={14} strokeWidth={1.5} />
                Dengar contoh
                {sampleIndex !== null && (
                  <span className="font-mono text-xs tabular-nums text-fg3">
                    {sampleIndex + 1}/{speaker.samples.length}
                  </span>
                )}
              </button>
              {sample && <p className="border-l-2 border-line-strong pl-3 text-[13px] text-fg2">{sample.text}</p>}
            </div>
          )}

          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (name.trim()) onAssign(name);
              setName("");
            }}
          >
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              list="known-names"
              placeholder={speaker.named ? "Ganti nama" : "Nama orang"}
              aria-label="Nama pembicara"
              className={`${input} h-8 text-[13px]`}
            />
            <button disabled={pending || !name.trim()} className={`${buttonPrimary} ${buttonSmall}`}>
              Simpan
            </button>
          </form>

          <div className="-ml-2 flex gap-1">
            {!ignored && (
              <button disabled={pending} onClick={onIgnore} className={`${buttonGhost} text-[13px]`}>
                Tandai tidak jelas
              </button>
            )}
            {(speaker.named || ignored) && (
              <button disabled={pending} onClick={onUnassign} className={`${buttonGhost} text-[13px]`}>
                Reset
              </button>
            )}
          </div>
        </div>
      )}
    </li>
  );
}
