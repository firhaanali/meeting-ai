"use client";

import { Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { addTermAction, deleteTermAction } from "@/app/actions";
import { buttonGhost, buttonPrimary, card, input } from "@/components/ui";

export function AddTermForm() {
  const [term, setTerm] = useState("");
  const [misheard, setMisheard] = useState("");
  const [pending, startTransition] = useTransition();

  return (
    <form
      className={`${card} flex flex-col gap-2 p-3 sm:flex-row`}
      onSubmit={(e) => {
        e.preventDefault();
        if (!term.trim()) return;
        startTransition(() => addTermAction(term, misheard));
        setTerm("");
        setMisheard("");
      }}
    >
      <input
        value={term}
        onChange={(e) => setTerm(e.target.value)}
        placeholder="Istilah, misal KPI"
        aria-label="Istilah"
        className={input}
      />
      <input
        value={misheard}
        onChange={(e) => setMisheard(e.target.value)}
        placeholder="Sering tertulis sebagai (opsional), misal kepeai"
        aria-label="Sering tertulis sebagai"
        className={input}
      />
      <button disabled={pending || !term.trim()} className={buttonPrimary}>
        Tambah
      </button>
    </form>
  );
}

export function TermRow({ term }: { term: { id: string; term: string; soundsLike: string[] } }) {
  const [pending, startTransition] = useTransition();
  return (
    <li className="flex items-center gap-3 px-5 py-3">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-[15px] font-medium">{term.term}</span>
        {term.soundsLike.length > 0 && (
          <span className="flex flex-wrap items-center gap-1.5 text-[13px] text-fg3">
            bukan
            {term.soundsLike.map((s) => (
              <span key={s} className="rounded-md bg-raised px-1.5 py-0.5 font-mono text-xs text-fg2">
                {s}
              </span>
            ))}
          </span>
        )}
      </div>
      <button
        disabled={pending}
        aria-label={`Hapus ${term.term}`}
        onClick={() => startTransition(() => deleteTermAction(term.id))}
        className={`${buttonGhost} w-8 px-0 hover:text-negative`}
      >
        <Trash2 size={16} strokeWidth={1.5} />
      </button>
    </li>
  );
}
