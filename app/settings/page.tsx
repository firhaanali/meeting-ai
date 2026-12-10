import { desc, isNull } from "drizzle-orm";
import { headers } from "next/headers";
import { Suspense } from "react";
import { Header } from "@/components/header";
import { CopyValue, TestEmailButton, TokenCreator, TokenRow } from "@/components/settings";
import { card } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getDb, t } from "@/lib/db";
import { emailConfigured } from "@/lib/email";

export default function SettingsPage() {
  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <div className="max-w-4xl space-y-10">
          <div className="space-y-2">
            <h1 className="text-[28px] font-medium leading-tight">Pengaturan</h1>
            <p className="max-w-[60ch] text-[15px] text-fg2">
              Kirim rekaman Voice Memos dari iPhone langsung ke Meeting AI lewat Shortcut, tanpa membuka aplikasi ini
            </p>
          </div>
          <Suspense fallback={<p className="text-sm text-fg3">Memuat…</p>}>
            <SettingsContent />
          </Suspense>
        </div>
      </main>
    </>
  );
}

async function SettingsContent() {
  await requireUser();
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const tokens = await getDb()
    .select({
      id: t.apiTokens.id,
      name: t.apiTokens.name,
      createdAt: t.apiTokens.createdAt,
      lastUsedAt: t.apiTokens.lastUsedAt,
    })
    .from(t.apiTokens)
    .where(isNull(t.apiTokens.revokedAt))
    .orderBy(desc(t.apiTokens.createdAt));

  return (
    <>
      <section className="space-y-3">
        <h2 className="flex items-baseline gap-2 text-[13px] font-medium text-fg2">
          Token API
          <span className="font-mono text-xs tabular-nums text-fg3">{tokens.length}</span>
        </h2>
        <div className={`${card} divide-y divide-line`}>
          <TokenCreator />
          {tokens.map((token) => (
            <TokenRow
              key={token.id}
              token={{
                id: token.id,
                name: token.name,
                createdAt: token.createdAt.toISOString(),
                lastUsedAt: token.lastUsedAt?.toISOString() ?? null,
              }}
            />
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-[13px] font-medium text-fg2">Notifikasi email</h2>
        <div className={`${card} space-y-3 px-5 py-4`}>
          <p className="flex items-center gap-2 text-sm">
            <span className={`size-1.5 rounded-full ${emailConfigured() ? "bg-positive" : "bg-fg3"}`} />
            {emailConfigured()
              ? `Aktif, dikirim ke ${process.env.NOTIFY_EMAIL} saat meeting gagal diproses`
              : "Belum aktif. Isi RESEND_API_KEY dan NOTIFY_EMAIL di Vercel"}
          </p>
          {emailConfigured() && <TestEmailButton />}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-[13px] font-medium text-fg2">Membuat Shortcut “Kirim ke Meeting AI”</h2>
        <ol className={`${card} divide-y divide-line`}>
          <Step n={1} title="Buat Shortcut baru">
            Buka app <b>Shortcuts</b>, ketuk <b>+</b>, beri nama <b>Kirim ke Meeting AI</b>. Ketuk ikon <b>ⓘ</b> lalu
            nyalakan <b>Show in Share Sheet</b>. Di aksi paling atas (Receive), pilih hanya <b>Files</b>
          </Step>
          <Step n={2} title="Get Contents of URL — minta tempat upload">
            <Field label="URL" value={`${origin}/api/uploads/init`} />
            <Field label="Method" value="POST" />
            <Field label="Header Authorization" value="Bearer <token dari atas>" copy={false} />
            <p>
              Request Body: <b>JSON</b>, tambah dua field Text
            </p>
            <Field label="filename" value="rekaman.m4a" />
            <Field label="source" value="ios_shortcut" />
          </Step>
          <Step n={3} title="Set Variable">
            Nama variabel <code>Upload</code>, isinya <b>Contents of URL</b> dari langkah 2
          </Step>
          <Step n={4} title="Get Dictionary Value">
            Get <b>Value</b> for <code>upload_url</code> in <code>Upload</code>
          </Step>
          <Step n={5} title="Get Contents of URL — upload file">
            <p>
              URL: <b>Dictionary Value</b>. Method <b>PUT</b>. Request Body: <b>File</b>, pilih <b>Shortcut Input</b>
            </p>
            <Field label="Header Content-Type" value="audio/mp4" />
          </Step>
          <Step n={6} title="Get Dictionary Value">
            Get <b>Value</b> for <code>complete_url</code> in <code>Upload</code>
          </Step>
          <Step n={7} title="Get Contents of URL — mulai proses">
            <p>
              URL: <b>Dictionary Value</b>. Method <b>POST</b>. Header <code>Authorization</code> sama seperti langkah 2
            </p>
            <p className="text-fg3">
              Opsional: Request Body JSON, field Text <code>recorded_at</code> diisi{" "}
              <b>Shortcut Input → Creation Date</b> dengan format <b>ISO 8601</b>, agar tanggal meeting mengikuti waktu
              rekam
            </p>
          </Step>
          <Step n={8} title="Get Dictionary Value, lalu Show Notification">
            Get <b>Value</b> for <code>message</code> in <b>Contents of URL</b>, lalu <b>Show Notification</b> dengan
            isi <b>Dictionary Value</b>. Isinya “Terkirim…” atau alasan gagal
          </Step>
        </ol>
        <p className="text-[13px] text-fg3">
          Cara pakai: Voice Memos → pilih rekaman → <b>Bagikan</b> → <b>Kirim ke Meeting AI</b>. Nama aksi di atas
          memakai bahasa Inggris; jika iPhone berbahasa Indonesia, cari aksinya dengan kata kunci “URL”, “Variable”,
          “Dictionary”
        </p>
      </section>
    </>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-4 px-5 py-4">
      <span className="grid size-6 shrink-0 place-items-center rounded-md bg-raised font-mono text-xs tabular-nums text-fg2">
        {n}
      </span>
      <div className="min-w-0 flex-1 space-y-2 text-sm text-fg2 [&_b]:font-medium [&_b]:text-fg [&_code]:rounded [&_code]:bg-raised [&_code]:px-1 [&_code]:font-mono [&_code]:text-[13px] [&_code]:text-fg">
        <p className="text-[15px] font-medium text-fg">{title}</p>
        {children}
      </div>
    </li>
  );
}

function Field({ label, value, copy = true }: { label: string; value: string; copy?: boolean }) {
  return (
    <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
      <span className="w-44 shrink-0 text-[13px] text-fg3">{label}</span>
      <CopyValue value={value} copy={copy} />
    </div>
  );
}
