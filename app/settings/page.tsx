import { count, desc, isNull, sql, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { headers } from "next/headers";
import { Suspense } from "react";
import { Header } from "@/components/header";
import { CopyValue, TestEmailButton, TokenCreator, TokenRow } from "@/components/settings";
import { card } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getDb, t } from "@/lib/db";
import { emailConfigured } from "@/lib/email";
import { formatClock } from "@/lib/transcript";

export default function SettingsPage() {
  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <div className="max-w-4xl space-y-10">
          <div className="space-y-2">
            <h1 className="text-[28px] font-medium leading-tight">Pengaturan</h1>
            <p className="max-w-[60ch] text-[15px] text-fg2">
              Biaya pemakaian, notifikasi, dan cara mengirim rekaman dari iPhone atau Chrome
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
      <CostSection />

      <section className="space-y-3">
        <h2 className="text-[13px] font-medium text-fg2">Notifikasi email</h2>
        <div className={`${card} space-y-3 px-5 py-4`}>
          <p className="flex items-start gap-2 text-sm">
            <span className={`mt-2 size-1.5 shrink-0 rounded-full ${emailConfigured() ? "bg-positive" : "bg-fg3"}`} />
            {emailConfigured()
              ? `Aktif, dikirim ke ${process.env.NOTIFY_EMAIL} saat meeting gagal diproses`
              : "Belum aktif. Isi RESEND_API_KEY dan NOTIFY_EMAIL di Vercel"}
          </p>
          {emailConfigured() && <TestEmailButton />}
        </div>
      </section>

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

      <section className="space-y-3">
        <h2 className="text-[13px] font-medium text-fg2">Memasang Chrome Extension untuk Google Meet, Zoom, atau Teams web</h2>
        <ol className={`${card} divide-y divide-line`}>
          <Step n={1} title="Muat ekstensi">
            Buka <code>chrome://extensions</code>, nyalakan <b>Developer mode</b>, klik <b>Load unpacked</b>, lalu
            pilih folder <code>extension</code> di project meeting-ai. Sematkan ikonnya lewat ikon puzzle di toolbar
          </Step>
          <Step n={2} title="Hubungkan ke Meeting AI">
            Klik ikon ekstensi → <b>Buka pengaturan</b>, isi alamat di bawah dan token baru dari bagian Token API di
            atas (misal nama “Chrome Extension”), lalu <b>Simpan & tes koneksi</b>
            <Field label="Alamat Meeting AI" value={origin} />
          </Step>
          <Step n={3} title="Izinkan mikrofon">
            Di halaman pengaturan ekstensi, klik <b>Izinkan mikrofon</b> agar suaramu ikut terekam
          </Step>
          <Step n={4} title="Rekam meeting">
            Di tab Google Meet, Zoom, atau Teams web, klik ikon ekstensi → <b>Mulai rekam</b>. Selesai meeting, klik{" "}
            <b>Berhenti & kirim</b>. Pakai headphone agar suara peserta tidak terekam dua kali lewat mikrofon
          </Step>
        </ol>
        <p className="text-[13px] text-fg3">
          Audio tab dan mikrofon digabung jadi satu rekaman, jadi suaramu dikenali lewat voice library seperti
          peserta lain. Rekaman disimpan di Chrome selama merekam; jika Chrome tertutup atau upload gagal, popup
          ekstensi menawarkan untuk mengirim ulang. Aplikasi desktop Teams/Zoom tidak bisa direkam, pakai versi web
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

const byMonth = (column: PgColumn) => sql<string>`to_char(${column} at time zone 'Asia/Jakarta', 'YYYY-MM')`;
const sumNumber = (value: SQL | PgColumn) => sql<number>`coalesce(sum(${value}), 0)`.mapWith(Number);

function usd(value: number) {
  if (value > 0 && value < 0.005) return "< $0.01";
  return `$${value.toFixed(2)}`;
}

async function CostSection() {
  const db = getDb();
  const [speech, summaries] = await Promise.all([
    db
      .select({
        month: byMonth(t.meetings.createdAt),
        meetings: count(),
        durationMs: sumNumber(t.meetings.durationMs),
        costUsd: sumNumber(t.meetings.speechCostUsd),
      })
      .from(t.meetings)
      .groupBy(sql`1`),
    db
      .select({ month: byMonth(t.summaries.createdAt), costUsd: sumNumber(t.summaries.costUsd) })
      .from(t.summaries)
      .groupBy(sql`1`),
  ]);

  const months = new Map<string, { meetings: number; durationMs: number; speech: number; summary: number }>();
  const row = (month: string) => months.get(month) ?? { meetings: 0, durationMs: 0, speech: 0, summary: 0 };
  for (const s of speech) months.set(s.month, { ...row(s.month), meetings: s.meetings, durationMs: s.durationMs, speech: s.costUsd });
  for (const s of summaries) months.set(s.month, { ...row(s.month), summary: s.costUsd });
  const rows = [...months.entries()].sort(([a], [b]) => b.localeCompare(a)).slice(0, 6);

  const credit = Number(process.env.SPEECH_CREDIT_USD) || 0;
  const ratePerHour = Number(process.env.SPEECH_COST_PER_HOUR_USD) || 0;
  const speechTotal = speech.reduce((sum, s) => sum + s.costUsd, 0);
  const remaining = Math.max(0, credit - speechTotal);
  const monthLabel = (month: string) =>
    new Date(`${month}-15T00:00:00Z`).toLocaleDateString("id-ID", { month: "long", year: "numeric", timeZone: "UTC" });

  return (
    <section className="space-y-3">
      <h2 className="text-[13px] font-medium text-fg2">Biaya</h2>
      <div className={`${card} overflow-hidden`}>
        {credit > 0 && (
          <div className="space-y-2 border-b border-line px-5 py-4">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <p className="text-sm">
                Kredit Speechmatics tersisa <span className="font-mono tabular-nums">{usd(remaining)}</span> dari{" "}
                <span className="font-mono tabular-nums">{usd(credit)}</span>
              </p>
              {ratePerHour > 0 && (
                <p className="text-[13px] text-fg3">≈ {Math.floor(remaining / ratePerHour)} jam audio lagi</p>
              )}
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-raised">
              <div className="h-full rounded-full bg-accent" style={{ width: `${(remaining / credit) * 100}%` }} />
            </div>
          </div>
        )}
        {rows.length === 0 ? (
          <p className="px-5 py-4 text-sm text-fg3">Belum ada pemakaian</p>
        ) : (
          <div>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[13px] text-fg3">
                  <th className="px-5 py-2.5 font-normal">Bulan</th>
                  <th className="px-3 py-2.5 text-right font-normal">Audio</th>
                  <th className="hidden px-3 py-2.5 text-right font-normal sm:table-cell">Transkripsi</th>
                  <th className="hidden px-3 py-2.5 text-right font-normal sm:table-cell">Rangkuman</th>
                  <th className="px-5 py-2.5 text-right font-normal">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line border-t border-line font-mono tabular-nums">
                {rows.map(([month, r]) => (
                  <tr key={month}>
                    <td className="whitespace-nowrap px-5 py-3 font-sans">{monthLabel(month)}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-right text-fg2">{formatClock(r.durationMs)}</td>
                    <td className="hidden px-3 py-3 text-right text-fg2 sm:table-cell">{usd(r.speech)}</td>
                    <td className="hidden px-3 py-3 text-right text-fg2 sm:table-cell">{usd(r.summary)}</td>
                    <td className="px-5 py-3 text-right">{usd(r.speech + r.summary)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="border-t border-line px-5 py-3 text-[13px] text-fg3">
          Perkiraan dari durasi audio dan tagihan OpenRouter per meeting. Meeting yang dihapus tidak ikut terhitung
        </p>
      </div>
    </section>
  );
}
