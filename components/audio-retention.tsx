"use client";

import { useTransition } from "react";
import { setKeepAudioAction } from "@/app/actions";

const linkButton = "text-fg2 underline decoration-line-strong underline-offset-2 transition-colors duration-150 hover:text-fg disabled:opacity-50";

export function AudioRetention({ meetingId, until, keep }: { meetingId: string; until: string | null; keep: boolean }) {
  const [pending, startTransition] = useTransition();
  if (!until) return <span className="text-fg3">Audio sudah dihapus, transkrip tetap tersimpan</span>;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1 text-fg3">
      <span>{keep ? "Audio disimpan permanen" : `Audio disimpan sampai ${until}`}</span>
      <button
        disabled={pending}
        onClick={() => startTransition(() => setKeepAudioAction(meetingId, !keep))}
        className={linkButton}
      >
        {keep ? "Batal simpan permanen" : "Simpan permanen"}
      </button>
      <a href={`/api/meetings/${meetingId}/audio`} className={linkButton}>
        Unduh audio
      </a>
    </span>
  );
}
