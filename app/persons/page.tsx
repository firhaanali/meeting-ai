import { asc, countDistinct, eq, sql } from "drizzle-orm";
import { Suspense } from "react";
import { Header } from "@/components/header";
import { PersonRow } from "@/components/person-row";
import { card } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getDb, t } from "@/lib/db";

export default function PersonsPage() {
  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <div className="max-w-4xl space-y-8">
          <div className="space-y-2">
            <h1 className="text-[28px] font-medium leading-tight">Pembicara</h1>
            <p className="max-w-[60ch] text-[15px] text-fg2">
              Orang yang sudah diberi nama. Sidik suara dari pembicara yang dikonfirmasi dipakai untuk mengenali mereka
              di meeting berikutnya. Mengganti nama menjadi nama orang lain yang sudah ada akan menggabungkan keduanya.
            </p>
          </div>
          <Suspense fallback={<p className="text-sm text-fg3">Memuat…</p>}>
            <PersonList />
          </Suspense>
        </div>
      </main>
    </>
  );
}

async function PersonList() {
  await requireUser();
  const persons = await getDb()
    .select({
      id: t.persons.id,
      name: t.persons.name,
      meetings: countDistinct(t.meetingSpeakers.meetingId),
      voiceSamples: sql<number>`coalesce(sum(case when ${t.meetingSpeakers.matchStatus} = 'confirmed'
        then jsonb_array_length(coalesce(${t.meetingSpeakers.speakerIdentifiers}, '[]'::jsonb)) else 0 end), 0)::int`,
    })
    .from(t.persons)
    .leftJoin(t.meetingSpeakers, eq(t.meetingSpeakers.personId, t.persons.id))
    .groupBy(t.persons.id)
    .orderBy(asc(t.persons.name));

  if (persons.length === 0) {
    return <p className="text-sm text-fg3">Belum ada. Beri nama pembicara di halaman meeting</p>;
  }
  return (
    <ul className={`${card} divide-y divide-line`}>
      {persons.map((p) => (
        <PersonRow key={p.id} person={p} />
      ))}
    </ul>
  );
}
