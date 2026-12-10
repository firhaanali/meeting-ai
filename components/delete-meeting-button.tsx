"use client";

import { Trash2 } from "lucide-react";
import { useTransition } from "react";
import { deleteMeetingAction } from "@/app/actions";
import { buttonGhost } from "@/components/ui";

export function DeleteMeetingButton({ meetingId, title }: { meetingId: string; title: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <button
      disabled={pending}
      aria-label="Hapus meeting"
      onClick={() => {
        if (confirm(`Hapus “${title}”? Audio, transkrip, dan rangkuman ikut terhapus permanen.`)) {
          startTransition(() => deleteMeetingAction(meetingId));
        }
      }}
      className={`${buttonGhost} mt-0.5 text-[13px] hover:text-negative`}
    >
      <Trash2 size={16} strokeWidth={1.5} />
      <span className="hidden sm:inline">{pending ? "Menghapus…" : "Hapus"}</span>
    </button>
  );
}
