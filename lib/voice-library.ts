import { and, desc, eq, isNotNull } from "drizzle-orm";
import { getDb, t } from "@/lib/db";

// Speechmatics accepts at most 50 identifiers per job.
const MAX_IDENTIFIERS = 50;
const MAX_PER_PERSON = 5;

export async function loadVoiceLibrary(): Promise<{ label: string; identifiers: string[] }[]> {
  const rows = await getDb()
    .select({ personId: t.meetingSpeakers.personId, identifiers: t.meetingSpeakers.speakerIdentifiers })
    .from(t.meetingSpeakers)
    .innerJoin(t.meetings, eq(t.meetingSpeakers.meetingId, t.meetings.id))
    .where(
      and(
        // Unconfirmed automatic matches must never become voice samples.
        eq(t.meetingSpeakers.matchStatus, "confirmed"),
        isNotNull(t.meetingSpeakers.personId),
        isNotNull(t.meetingSpeakers.speakerIdentifiers),
      ),
    )
    .orderBy(desc(t.meetings.createdAt));

  const byPerson = new Map<string, string[]>();
  let total = 0;
  for (const row of rows) {
    for (const id of row.identifiers ?? []) {
      if (total >= MAX_IDENTIFIERS) break;
      const list = byPerson.get(row.personId!) ?? [];
      if (list.length >= MAX_PER_PERSON || list.includes(id)) continue;
      list.push(id);
      byPerson.set(row.personId!, list);
      total++;
    }
  }
  return [...byPerson].map(([label, identifiers]) => ({ label, identifiers }));
}
