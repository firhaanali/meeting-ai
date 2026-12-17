"use client";

import { useState, useTransition } from "react";
import { replaceInTranscriptAction } from "@/app/actions";
import { buttonSecondary, buttonSmall, card, input } from "@/components/ui";

export function CorrectionPanel({ meetingId }: { meetingId: string }) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [remember, setRemember] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!from.trim() || !to.trim()) return;
    startTransition(async () => {
      const { changed } = await replaceInTranscriptAction(meetingId, from, to, remember);
      setMessage(
        changed
          ? `${changed} kalimat diperbaiki${remember ? ", dan disimpan ke kamus" : ""}`
          : `“${from.trim()}” tidak ditemukan${remember ? ", tapi disimpan ke kamus" : ""}`,
      );
      setFrom("");
      setTo("");
    });
  }

  return (
    <form onSubmit={submit} className={`${card} space-y-3 p-4`}>
      <div className="space-y-1">
        <h2 className="text-sm font-medium">Perbaiki istilah</h2>
        <p className="text-[13px] text-fg3">Ganti kata yang salah dengar di seluruh transkrip ini</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="text-xs text-fg2">Tertulis</span>
          <input
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            placeholder="kepeai"
            className={`${input} h-8 text-[13px]`}
          />
        </label>
        <label className="space-y-1">
          <span className="text-xs text-fg2">Seharusnya</span>
          <input
            value={to}
            onChange={(e) => setTo(e.target.value)}
            placeholder="KPI"
            className={`${input} h-8 text-[13px]`}
          />
        </label>
      </div>
      <label className="flex items-start gap-2 text-[13px] text-fg2">
        <input
          type="checkbox"
          checked={remember}
          onChange={(e) => setRemember(e.target.checked)}
          className="mt-0.5 size-4 accent-[var(--accent)]"
        />
        Simpan ke kamus agar benar di rekaman berikutnya
      </label>
      <button disabled={pending || !from.trim() || !to.trim()} className={`${buttonSecondary} ${buttonSmall} w-full`}>
        Ganti di transkrip
      </button>
      {message && <p className="text-[13px] text-fg2">{message}</p>}
    </form>
  );
}
