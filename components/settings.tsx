"use client";

import { Check, Copy } from "lucide-react";
import { useState, useTransition } from "react";
import { createTokenAction, revokeTokenAction, sendTestEmailAction } from "@/app/actions";
import { buttonGhost, buttonPrimary, buttonSecondary, buttonSmall, input } from "@/components/ui";

export function CopyValue({ value, copy = true }: { value: string; copy?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className="flex min-w-0 flex-1 items-center gap-1 rounded-lg bg-raised py-1 pl-3 pr-1">
      <code className="min-w-0 flex-1 truncate font-mono text-[13px] text-fg">{value}</code>
      {copy && (
        <button
          type="button"
          aria-label="Salin"
          onClick={async () => {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
          className={`${buttonGhost} h-7 w-7 px-0`}
        >
          {copied ? <Check size={14} strokeWidth={1.5} /> : <Copy size={14} strokeWidth={1.5} />}
        </button>
      )}
    </span>
  );
}

export function TokenCreator() {
  const [name, setName] = useState("iPhone Shortcut");
  const [token, setToken] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="space-y-3 px-5 py-4">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          startTransition(async () => {
            const result = await createTokenAction(name);
            if (result) setToken(result.token);
          });
        }}
      >
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-label="Nama token"
          className={`${input} h-8 text-[13px] sm:max-w-64`}
        />
        <button disabled={pending || !name.trim()} className={`${buttonPrimary} ${buttonSmall}`}>
          Buat token
        </button>
      </form>
      {token && (
        <div className="space-y-2 rounded-lg bg-accent-soft p-3">
          <p className="text-[13px] text-fg">
            Salin sekarang. Token ini hanya ditampilkan sekali, isi ke header{" "}
            <code className="font-mono">Authorization</code> sebagai{" "}
            <code className="font-mono">Bearer {"<token>"}</code>
          </p>
          <CopyValue value={token} />
        </div>
      )}
    </div>
  );
}

const dateFormat = (iso: string) =>
  new Date(iso).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" });

export function TokenRow({
  token,
}: {
  token: { id: string; name: string; createdAt: string; lastUsedAt: string | null };
}) {
  const [pending, startTransition] = useTransition();
  return (
    <div className="flex items-center gap-3 px-5 py-3">
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="text-sm font-medium">{token.name}</p>
        <p className="text-[13px] text-fg3">
          Dibuat {dateFormat(token.createdAt)} ·{" "}
          {token.lastUsedAt ? `terakhir dipakai ${dateFormat(token.lastUsedAt)}` : "belum pernah dipakai"}
        </p>
      </div>
      <button
        disabled={pending}
        onClick={() => {
          if (confirm(`Cabut token "${token.name}"? Shortcut yang memakainya akan berhenti bekerja.`)) {
            startTransition(() => revokeTokenAction(token.id));
          }
        }}
        className={`${buttonGhost} text-[13px] hover:text-negative`}
      >
        Cabut
      </button>
    </div>
  );
}

export function TestEmailButton() {
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        disabled={pending}
        onClick={() => startTransition(async () => setResult(await sendTestEmailAction()))}
        className={`${buttonSecondary} ${buttonSmall}`}
      >
        {pending ? "Mengirim…" : "Kirim email tes"}
      </button>
      {result && <p className={`text-[13px] ${result.ok ? "text-fg2" : "text-negative"}`}>{result.message}</p>}
    </div>
  );
}
