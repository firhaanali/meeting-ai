"use client";

import { Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { deletePersonAction, renamePersonAction } from "@/app/actions";
import { buttonGhost, buttonPrimary, buttonSmall, input } from "@/components/ui";

type Person = { id: string; name: string; meetings: number; voiceSamples: number };

export function PersonRow({ person }: { person: Person }) {
  const [name, setName] = useState("");
  const [pending, startTransition] = useTransition();

  const recognizable = person.voiceSamples > 0;
  const status = recognizable
    ? `${person.voiceSamples} sidik suara · dikenali otomatis`
    : person.meetings > 0
      ? "Belum ada sidik suara"
      : "Belum muncul di meeting";

  return (
    <li className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-[15px] font-medium">{person.name}</p>
        <p className="flex items-center gap-2 text-[13px] text-fg3">
          <span className={`size-1.5 rounded-full ${recognizable ? "bg-positive" : "border border-fg3"}`} />
          <span className="font-mono tabular-nums">{person.meetings}</span> meeting · {status}
        </p>
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          startTransition(() => renamePersonAction(person.id, name));
          setName("");
        }}
      >
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ganti nama atau gabung"
          aria-label={`Ganti nama ${person.name}`}
          className={`${input} h-8 text-[13px] sm:w-52`}
        />
        <button disabled={pending || !name.trim()} className={`${buttonPrimary} ${buttonSmall}`}>
          Simpan
        </button>
        <button
          type="button"
          disabled={pending}
          aria-label={`Hapus ${person.name}`}
          onClick={() => {
            if (confirm(`Hapus "${person.name}" beserta sidik suaranya? Pembicara terkait akan kembali tanpa nama.`)) {
              startTransition(() => deletePersonAction(person.id));
            }
          }}
          className={`${buttonGhost} w-8 px-0 hover:text-negative`}
        >
          <Trash2 size={16} strokeWidth={1.5} />
        </button>
      </form>
    </li>
  );
}
