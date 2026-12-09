import { desc } from "drizzle-orm";
import { Suspense } from "react";
import { Header } from "@/components/header";
import { AddTermForm, TermRow } from "@/components/vocabulary";
import { card } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getDb, t } from "@/lib/db";

export default function VocabularyPage() {
  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <div className="max-w-4xl space-y-8">
          <div className="space-y-2">
            <h1 className="text-[28px] font-medium leading-tight">Kamus</h1>
            <p className="max-w-[60ch] text-[15px] text-fg2">
              Istilah dan singkatan yang sering salah dengar. Kamus dikirim ke mesin transkripsi untuk setiap rekaman
              baru, nama pembicara ikut otomatis. Kolom “sering tertulis sebagai” membantu mesin mengenali pelafalannya.
            </p>
          </div>
          <AddTermForm />
          <Suspense fallback={<p className="text-sm text-fg3">Memuat…</p>}>
            <TermList />
          </Suspense>
        </div>
      </main>
    </>
  );
}

async function TermList() {
  await requireUser();
  const terms = await getDb()
    .select({ id: t.vocabularyTerms.id, term: t.vocabularyTerms.term, soundsLike: t.vocabularyTerms.soundsLike })
    .from(t.vocabularyTerms)
    .orderBy(desc(t.vocabularyTerms.createdAt));

  if (terms.length === 0) return <p className="text-sm text-fg3">Kamus masih kosong</p>;
  return (
    <section className="space-y-3">
      <h2 className="flex items-baseline gap-2 text-[13px] font-medium text-fg2">
        Istilah
        <span className="font-mono text-xs tabular-nums text-fg3">{terms.length}</span>
      </h2>
      <ul className={`${card} divide-y divide-line`}>
        {terms.map((term) => (
          <TermRow key={term.id} term={term} />
        ))}
      </ul>
    </section>
  );
}
