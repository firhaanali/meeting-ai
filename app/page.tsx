import { desc } from "drizzle-orm";
import Link from "next/link";
import { Suspense } from "react";
import { AutoRefresh } from "@/components/auto-refresh";
import { Header } from "@/components/header";
import { SearchForm } from "@/components/search-form";
import { StatusBadge } from "@/components/status";
import { card } from "@/components/ui";
import { UploadForm } from "@/components/upload-form";
import { requireUser } from "@/lib/auth";
import { getDb, t } from "@/lib/db";
import { formatClock } from "@/lib/transcript";

export default function HomePage() {
  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <div className="max-w-4xl space-y-8">
          <Suspense fallback={<p className="text-sm text-fg3">Memuat…</p>}>
            <MeetingList />
          </Suspense>
        </div>
      </main>
    </>
  );
}

async function MeetingList() {
  await requireUser();
  const meetings = await getDb()
    .select({
      id: t.meetings.id,
      title: t.meetings.title,
      status: t.meetings.status,
      currentStep: t.meetings.currentStep,
      durationMs: t.meetings.durationMs,
      recordedAt: t.meetings.recordedAt,
    })
    .from(t.meetings)
    .orderBy(desc(t.meetings.createdAt))
    .limit(100);

  const processing = meetings.some((m) => m.status === "processing" || m.status === "uploaded");
  const totalMs = meetings.reduce((sum, m) => sum + (m.durationMs ?? 0), 0);

  return (
    <>
      {processing && <AutoRefresh />}
      <div className="flex items-end justify-between gap-4">
        <h1 className="text-[28px] font-medium leading-tight">Meeting</h1>
        {meetings.length > 0 && (
          <p className="font-mono text-xs tabular-nums text-fg3">
            {meetings.length} rekaman · {formatClock(totalMs)}
          </p>
        )}
      </div>
      <UploadForm />
      {meetings.length > 0 && <SearchForm />}
      {meetings.length === 0 ? (
        <p className="text-sm text-fg3">Belum ada meeting. Upload rekaman pertama di atas</p>
      ) : (
        <ul className={`${card} divide-y divide-line overflow-hidden`}>
          {meetings.map((m) => (
            <li key={m.id}>
              <Link
                href={`/meetings/${m.id}`}
                className="flex items-center gap-4 px-5 py-4 transition-colors duration-150 hover:bg-raised"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="truncate text-[15px] font-medium">{m.title}</p>
                  <p className="text-[13px] text-fg3">
                    {m.recordedAt?.toLocaleString("id-ID", {
                      timeZone: "Asia/Jakarta",
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                </div>
                {m.status === "done" ? (
                  <span className="font-mono text-[13px] tabular-nums text-fg2">
                    {m.durationMs ? formatClock(m.durationMs) : ""}
                  </span>
                ) : (
                  <StatusBadge status={m.status} step={m.currentStep} />
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
