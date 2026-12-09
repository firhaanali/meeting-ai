import { asc } from "drizzle-orm";
import { getDb, t } from "@/lib/db";
import type { VocabularyTerm } from "@/lib/speech/types";

export async function loadVocabulary(): Promise<VocabularyTerm[]> {
  const db = getDb();
  const [terms, persons] = await Promise.all([
    db
      .select({ content: t.vocabularyTerms.term, soundsLike: t.vocabularyTerms.soundsLike })
      .from(t.vocabularyTerms)
      .orderBy(asc(t.vocabularyTerms.createdAt)),
    db.select({ name: t.persons.name }).from(t.persons),
  ]);
  const seen = new Set(terms.map((v) => v.content.toLowerCase()));
  const names = persons.map((p) => p.name).filter((n) => !seen.has(n.toLowerCase()));
  return [...terms, ...names.map((content) => ({ content, soundsLike: [] }))];
}
