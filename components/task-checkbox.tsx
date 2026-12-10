"use client";

import { Check } from "lucide-react";
import { useOptimistic, useTransition } from "react";
import { setActionItemDoneAction } from "@/app/actions";

export function TaskCheckbox({ meetingId, task, done }: { meetingId: string; task: string; done: boolean }) {
  const [optimisticDone, setOptimisticDone] = useOptimistic(done);
  const [, startTransition] = useTransition();
  return (
    <button
      role="checkbox"
      aria-checked={optimisticDone}
      aria-label={optimisticDone ? "Tandai belum selesai" : "Tandai selesai"}
      onClick={() =>
        startTransition(async () => {
          setOptimisticDone(!optimisticDone);
          await setActionItemDoneAction(meetingId, task, !optimisticDone);
        })
      }
      className={`mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-md border transition-colors duration-150 ${
        optimisticDone ? "border-positive bg-positive text-bg" : "border-line-strong hover:border-fg3"
      }`}
    >
      {optimisticDone && <Check size={14} strokeWidth={2} />}
    </button>
  );
}
