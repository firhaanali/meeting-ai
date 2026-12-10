import { asc, desc, eq, ilike } from "drizzle-orm";
import { Suspense } from "react";
import { Header } from "@/components/header";
import { SearchForm } from "@/components/search-form";
import { card } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getDb, t } from "@/lib/db";
import { formatClock } from "@/lib/transcript";

const MAX_HITS_SHOWN = 3;

export default function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <div className="max-w-4xl space-y-8">
          <h1 className="text-[28px] font-medium leading-tight">Cari</h1>
          <Suspense fallback={<SearchForm />}>
            <Results searchParams={searchParams} />
          </Suspense>
        </div>
      </main>
    </>
  );
}

function snippet(text: string, query: string, radius = 70) {
  const at = text.toLowerCase().indexOf(query.toLowerCase());
  if (at < 0) return { before: text.slice(0, radius * 2), match: "", after: "" };
  const start = Math.max(0, at - radius);
  const end = Math.min(text.length, at + query.length + radius);
  return {
    before: (start > 0 ? "…" : "") + text.slice(start, at),
    match: text.slice(at, at + query.length),
    after: text.slice(at + query.length, end) + (end < text.length ? "…" : ""),
  };
}

async function Results({ searchParams }: { searchParams: PageProps<"/search">["searchParams"] }) {
  await requireUser();
  const raw = (await searchParams).q;
  const q = (Array.isArray(raw) ? raw[0] : raw)?.trim().replace(/\s+/g, " ").slice(0, 100) ?? "";
  if (q.length < 2) return <SearchForm autoFocus />;

  const pattern = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  const db = getDb();
  const meetingCols = {
    meetingId: t.meetings.id,
    title: t.meetings.title,
    recordedAt: t.meetings.recordedAt,
    createdAt: t.meetings.createdAt,
  };
  const [titleHits, segmentHits] = await Promise.all([
    db.select(meetingCols).from(t.meetings).where(ilike(t.meetings.title, pattern)).limit(50),
    db
      .select({ ...meetingCols, seq: t.transcriptSegments.seq, startMs: t.transcriptSegments.startMs, text: t.transcriptSegments.text })
      .from(t.transcriptSegments)
      .innerJoin(t.meetings, eq(t.transcriptSegments.meetingId, t.meetings.id))
      .where(ilike(t.transcriptSegments.text, pattern))
      .orderBy(desc(t.meetings.createdAt), asc(t.transcriptSegments.seq))
      .limit(500),
  ]);

  type Group = (typeof titleHits)[number] & { hits: typeof segmentHits };
  const groups = new Map<string, Group>();
  for (const m of titleHits) groups.set(m.meetingId, { ...m, hits: [] });
  for (const hit of segmentHits) {
    const group = groups.get(hit.meetingId) ?? { ...hit, hits: [] };
    group.hits.push(hit);
    groups.set(hit.meetingId, group);
  }
  const results = [...groups.values()].sort(
    (a, b) => (b.recordedAt ?? b.createdAt).getTime() - (a.recordedAt ?? a.createdAt).getTime(),
  );

  return (
    <>
      <SearchForm defaultValue={q} />
      {results.length === 0 ? (
        <p className="text-sm text-fg3">Tidak ada meeting yang memuat “{q}”</p>
      ) : (
        <section className="space-y-3">
          <h2 className="flex items-baseline gap-2 text-[13px] font-medium text-fg2">
            Hasil
            <span className="font-mono text-xs tabular-nums text-fg3">{results.length} meeting</span>
          </h2>
          <ul className="space-y-3">
            {results.map((r) => (
              <li key={r.meetingId} className={`${card} overflow-hidden`}>
                <a
                  href={`/meetings/${r.meetingId}`}
                  className="flex items-baseline justify-between gap-4 px-5 py-4 transition-colors duration-150 hover:bg-raised"
                >
                  <span className="min-w-0 truncate text-[15px] font-medium">{r.title}</span>
                  <span className="shrink-0 text-[13px] text-fg3">
                    {(r.recordedAt ?? r.createdAt).toLocaleDateString("id-ID", {
                      timeZone: "Asia/Jakarta",
                      dateStyle: "medium",
                    })}
                  </span>
                </a>
                {r.hits.length > 0 && (
                  <ul className="divide-y divide-line border-t border-line">
                    {r.hits.slice(0, MAX_HITS_SHOWN).map((hit) => {
                      const s = snippet(hit.text, q);
                      return (
                        <li key={hit.seq}>
                          <a
                            href={`/meetings/${r.meetingId}#seg-${hit.seq}`}
                            className="flex gap-3 px-5 py-3 transition-colors duration-150 hover:bg-raised"
                          >
                            <span className="mt-0.5 shrink-0 font-mono text-xs tabular-nums text-fg3">
                              {formatClock(hit.startMs)}
                            </span>
                            <span className="text-sm leading-6 text-fg2">
                              {s.before}
                              <mark className="rounded bg-accent-soft px-0.5 text-fg">{s.match}</mark>
                              {s.after}
                            </span>
                          </a>
                        </li>
                      );
                    })}
                    {r.hits.length > MAX_HITS_SHOWN && (
                      <li className="px-5 py-2.5 text-[13px] text-fg3">
                        {r.hits.length - MAX_HITS_SHOWN} kalimat lain cocok
                      </li>
                    )}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
