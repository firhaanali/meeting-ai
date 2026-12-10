"use client";

import { Download, Pencil } from "lucide-react";
import { useState, useTransition } from "react";
import { renameMeetingAction } from "@/app/actions";
import { DeleteMeetingButton } from "@/components/delete-meeting-button";
import { buttonGhost, buttonPrimary, buttonSmall, input } from "@/components/ui";

export function MeetingTitle({ meetingId, title }: { meetingId: string; title: string }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(title);
  const [pending, startTransition] = useTransition();

  if (editing) {
    return (
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          setEditing(false);
          if (value.trim() && value.trim() !== title) startTransition(() => renameMeetingAction(meetingId, value));
        }}
      >
        <input
          autoFocus
          value={value}
          maxLength={200}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setValue(title);
              setEditing(false);
            }
          }}
          aria-label="Judul meeting"
          className={`${input} h-11 text-lg`}
        />
        <div className="flex gap-2">
          <button disabled={!value.trim()} className={`${buttonPrimary} ${buttonSmall} sm:h-11`}>
            Simpan
          </button>
          <button
            type="button"
            onClick={() => {
              setValue(title);
              setEditing(false);
            }}
            className={`${buttonGhost} sm:h-11`}
          >
            Batal
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="flex items-start justify-between gap-4">
      <h1 className={`min-w-0 text-balance break-words text-[28px] font-medium leading-tight ${pending ? "text-fg3" : ""}`}>
        {pending ? value : title}
      </h1>
      <div className="mt-0.5 flex shrink-0 gap-1">
        <button
          onClick={() => {
            setValue(title);
            setEditing(true);
          }}
          aria-label="Ubah judul"
          className={`${buttonGhost} text-[13px]`}
        >
          <Pencil size={16} strokeWidth={1.5} />
          <span className="hidden sm:inline">Ubah judul</span>
        </button>
        <a
          href={`/api/meetings/${meetingId}/export`}
          aria-label="Unduh transkrip dan rangkuman (Markdown)"
          title="Unduh transkrip dan rangkuman (Markdown)"
          className={`${buttonGhost} text-[13px]`}
        >
          <Download size={16} strokeWidth={1.5} />
          <span className="hidden sm:inline">Unduh</span>
        </a>
        <DeleteMeetingButton meetingId={meetingId} title={title} />
      </div>
    </div>
  );
}
