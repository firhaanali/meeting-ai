"use server";

import { and, eq, ne, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { start } from "workflow/api";
import { z } from "zod";
import { taskKey } from "@/lib/action-items";
import { logout, newToken, requireUser, sha256 } from "@/lib/auth";
import { deleteMeetingBlobs } from "@/lib/blob";
import { regexReplacement, wordPattern } from "@/lib/correction";
import { emailConfigured, sendEmail } from "@/lib/email";
import { getDb, t } from "@/lib/db";
import { processMeeting } from "@/workflows/process-meeting";

const Uuid = z.uuid();
const cleanText = (value: string, max: number) => value.trim().replace(/\s+/g, " ").slice(0, max);

export async function logoutAction() {
  await logout();
  redirect("/login");
}

async function restartPipeline(meetingId: string, allowed: string[]) {
  await requireUser();
  const db = getDb();
  const [meeting] = await db
    .select({ status: t.meetings.status })
    .from(t.meetings)
    .where(eq(t.meetings.id, Uuid.parse(meetingId)));
  if (!meeting || !allowed.includes(meeting.status)) return;

  const run = await start(processMeeting, [meetingId]);
  await db
    .update(t.meetings)
    .set({ workflowRunId: run.runId, status: "processing", currentStep: "queued", error: null, updatedAt: new Date() })
    .where(eq(t.meetings.id, meetingId));
  refresh();
}

export async function retryMeetingAction(meetingId: string) {
  await restartPipeline(meetingId, ["failed"]);
}

export async function regenerateSummaryAction(meetingId: string) {
  await restartPipeline(meetingId, ["done", "failed"]);
}

export async function deleteMeetingAction(meetingId: string) {
  await requireUser();
  const id = Uuid.parse(meetingId);
  await deleteMeetingBlobs(id);
  await getDb().delete(t.meetings).where(eq(t.meetings.id, id));
  redirect("/");
}

export async function renameMeetingAction(meetingId: string, rawTitle: string) {
  await requireUser();
  const title = cleanText(rawTitle, 200);
  if (!title) return;
  await getDb()
    .update(t.meetings)
    .set({ title, autoTitle: false, updatedAt: new Date() })
    .where(eq(t.meetings.id, Uuid.parse(meetingId)));
  refresh();
}

export async function setKeepAudioAction(meetingId: string, keep: boolean) {
  await requireUser();
  await getDb()
    .update(t.meetings)
    .set({ keepAudio: keep })
    .where(eq(t.meetings.id, Uuid.parse(meetingId)));
  refresh();
}

export async function setActionItemDoneAction(meetingId: string, task: string, done: boolean) {
  await requireUser();
  const id = Uuid.parse(meetingId);
  const key = taskKey(task).slice(0, 1000);
  if (!key) return;
  const db = getDb();
  if (done) {
    await db.insert(t.completedActionItems).values({ meetingId: id, taskKey: key }).onConflictDoNothing();
  } else {
    await db
      .delete(t.completedActionItems)
      .where(and(eq(t.completedActionItems.meetingId, id), eq(t.completedActionItems.taskKey, key)));
  }
  refresh();
}

async function getSpeaker(meetingId: string, speakerId: string) {
  const [speaker] = await getDb()
    .select()
    .from(t.meetingSpeakers)
    .where(
      and(eq(t.meetingSpeakers.id, Uuid.parse(speakerId)), eq(t.meetingSpeakers.meetingId, Uuid.parse(meetingId))),
    );
  return speaker ?? null;
}

async function mergeSpeakers(meetingId: string, fromId: string, intoId: string) {
  const db = getDb();
  const [from, into] = await Promise.all([getSpeaker(meetingId, fromId), getSpeaker(meetingId, intoId)]);
  if (!from || !into) return;
  const identifiers = [...new Set([...(into.speakerIdentifiers ?? []), ...(from.speakerIdentifiers ?? [])])];
  await db.batch([
    db
      .update(t.transcriptSegments)
      .set({ meetingSpeakerId: into.id })
      .where(eq(t.transcriptSegments.meetingSpeakerId, from.id)),
    db.update(t.meetingSpeakers).set({ speakerIdentifiers: identifiers }).where(eq(t.meetingSpeakers.id, into.id)),
    db.delete(t.meetingSpeakers).where(eq(t.meetingSpeakers.id, from.id)),
  ]);
}

export async function assignSpeakerAction(meetingId: string, speakerId: string, rawName: string) {
  await requireUser();
  const name = rawName.trim().replace(/\s+/g, " ");
  if (!name || name.length > 100) return;
  const db = getDb();
  const speaker = await getSpeaker(meetingId, speakerId);
  if (!speaker) return;

  let [person] = await db
    .select()
    .from(t.persons)
    .where(sql`lower(${t.persons.name}) = lower(${name})`)
    .limit(1);
  if (!person) [person] = await db.insert(t.persons).values({ name }).returning();

  const [sameNamed] = await db
    .select({ id: t.meetingSpeakers.id })
    .from(t.meetingSpeakers)
    .where(
      and(
        eq(t.meetingSpeakers.meetingId, meetingId),
        eq(t.meetingSpeakers.personId, person.id),
        ne(t.meetingSpeakers.id, speaker.id),
      ),
    );
  if (sameNamed) {
    await mergeSpeakers(meetingId, speaker.id, sameNamed.id);
  } else {
    await db
      .update(t.meetingSpeakers)
      .set({ personId: person.id, matchStatus: "confirmed" })
      .where(eq(t.meetingSpeakers.id, speaker.id));
  }
  refresh();
}

export async function confirmSpeakerAction(meetingId: string, speakerId: string) {
  await requireUser();
  const speaker = await getSpeaker(meetingId, speakerId);
  if (!speaker?.personId) return;
  await getDb().update(t.meetingSpeakers).set({ matchStatus: "confirmed" }).where(eq(t.meetingSpeakers.id, speaker.id));
  refresh();
}

export async function ignoreSpeakerAction(meetingId: string, speakerId: string) {
  await requireUser();
  const speaker = await getSpeaker(meetingId, speakerId);
  if (!speaker) return;
  await getDb()
    .update(t.meetingSpeakers)
    .set({ personId: null, matchStatus: "ignored", matchScore: null })
    .where(eq(t.meetingSpeakers.id, speaker.id));
  refresh();
}

export async function unassignSpeakerAction(meetingId: string, speakerId: string) {
  await requireUser();
  const speaker = await getSpeaker(meetingId, speakerId);
  if (!speaker) return;
  await getDb()
    .update(t.meetingSpeakers)
    .set({ personId: null, matchStatus: "unknown", matchScore: null })
    .where(eq(t.meetingSpeakers.id, speaker.id));
  refresh();
}

async function mergePersons(fromId: string, intoId: string) {
  const db = getDb();
  const fromSpeakers = await db
    .select({ id: t.meetingSpeakers.id, meetingId: t.meetingSpeakers.meetingId })
    .from(t.meetingSpeakers)
    .where(eq(t.meetingSpeakers.personId, fromId));
  for (const sp of fromSpeakers) {
    const [target] = await db
      .select({ id: t.meetingSpeakers.id })
      .from(t.meetingSpeakers)
      .where(and(eq(t.meetingSpeakers.meetingId, sp.meetingId), eq(t.meetingSpeakers.personId, intoId)));
    if (target) await mergeSpeakers(sp.meetingId, sp.id, target.id);
    else await db.update(t.meetingSpeakers).set({ personId: intoId }).where(eq(t.meetingSpeakers.id, sp.id));
  }
  await db.delete(t.persons).where(eq(t.persons.id, fromId));
}

export async function renamePersonAction(personId: string, rawName: string) {
  await requireUser();
  const name = rawName.trim().replace(/\s+/g, " ");
  if (!name || name.length > 100) return;
  const db = getDb();
  const id = Uuid.parse(personId);
  const [existing] = await db
    .select({ id: t.persons.id })
    .from(t.persons)
    .where(and(sql`lower(${t.persons.name}) = lower(${name})`, ne(t.persons.id, id)))
    .limit(1);
  if (existing) await mergePersons(id, existing.id);
  else await db.update(t.persons).set({ name }).where(eq(t.persons.id, id));
  refresh();
}

export async function deletePersonAction(personId: string) {
  await requireUser();
  const db = getDb();
  const id = Uuid.parse(personId);
  await db.batch([
    db
      .update(t.meetingSpeakers)
      .set({ personId: null, matchStatus: "unknown", matchScore: null, speakerIdentifiers: null })
      .where(eq(t.meetingSpeakers.personId, id)),
    db.delete(t.persons).where(eq(t.persons.id, id)),
  ]);
  refresh();
}

export async function setSegmentSpeakerAction(meetingId: string, seq: number, speakerId: string) {
  await requireUser();
  const speaker = await getSpeaker(meetingId, speakerId);
  if (!speaker || !Number.isInteger(seq)) return;
  await getDb()
    .update(t.transcriptSegments)
    .set({ meetingSpeakerId: speaker.id })
    .where(and(eq(t.transcriptSegments.meetingId, meetingId), eq(t.transcriptSegments.seq, seq)));
  refresh();
}

export async function setSegmentTextAction(meetingId: string, seq: number, rawText: string) {
  await requireUser();
  const text = cleanText(rawText, 5000);
  if (!text || !Number.isInteger(seq)) return;
  await getDb()
    .update(t.transcriptSegments)
    .set({ text })
    .where(and(eq(t.transcriptSegments.meetingId, Uuid.parse(meetingId)), eq(t.transcriptSegments.seq, seq)));
  refresh();
}

async function upsertTerm(term: string, misheard: string | null) {
  const db = getDb();
  const soundsLike = misheard && misheard.toLowerCase() !== term.toLowerCase() ? [misheard.toLowerCase()] : [];
  const [existing] = await db
    .select()
    .from(t.vocabularyTerms)
    .where(sql`lower(${t.vocabularyTerms.term}) = lower(${term})`)
    .limit(1);
  if (!existing) {
    await db.insert(t.vocabularyTerms).values({ term, soundsLike });
  } else if (soundsLike.length && !existing.soundsLike.includes(soundsLike[0])) {
    await db
      .update(t.vocabularyTerms)
      .set({ soundsLike: [...existing.soundsLike, ...soundsLike] })
      .where(eq(t.vocabularyTerms.id, existing.id));
  }
}

export async function replaceInTranscriptAction(
  meetingId: string,
  rawFrom: string,
  rawTo: string,
  addToDictionary: boolean,
): Promise<{ changed: number }> {
  await requireUser();
  const from = cleanText(rawFrom, 100);
  const to = cleanText(rawTo, 100);
  if (!from || !to || from === to) return { changed: 0 };

  const pattern = wordPattern(from);
  const replacement = regexReplacement(to);
  const rows = await getDb()
    .update(t.transcriptSegments)
    .set({ text: sql`regexp_replace(${t.transcriptSegments.text}, ${pattern}, ${replacement}, 'gi')` })
    .where(
      and(eq(t.transcriptSegments.meetingId, Uuid.parse(meetingId)), sql`${t.transcriptSegments.text} ~* ${pattern}`),
    )
    .returning({ id: t.transcriptSegments.id });

  if (addToDictionary) await upsertTerm(to, from);
  refresh();
  return { changed: rows.length };
}

export async function addTermAction(rawTerm: string, rawMisheard: string) {
  await requireUser();
  const term = cleanText(rawTerm, 100);
  if (!term) return;
  await upsertTerm(term, cleanText(rawMisheard, 100) || null);
  refresh();
}

export async function deleteTermAction(termId: string) {
  await requireUser();
  await getDb()
    .delete(t.vocabularyTerms)
    .where(eq(t.vocabularyTerms.id, Uuid.parse(termId)));
  refresh();
}

export async function createTokenAction(rawName: string): Promise<{ token: string } | null> {
  await requireUser();
  const name = cleanText(rawName, 60);
  if (!name) return null;
  const token = `mai_${newToken()}`;
  await getDb()
    .insert(t.apiTokens)
    .values({ name, tokenHash: sha256(token) });
  refresh();
  return { token };
}

export async function revokeTokenAction(tokenId: string) {
  await requireUser();
  await getDb()
    .update(t.apiTokens)
    .set({ revokedAt: new Date() })
    .where(eq(t.apiTokens.id, Uuid.parse(tokenId)));
  refresh();
}

export async function sendTestEmailAction(): Promise<{ ok: boolean; message: string }> {
  await requireUser();
  if (!emailConfigured()) return { ok: false, message: "RESEND_API_KEY atau NOTIFY_EMAIL belum diisi" };
  try {
    await sendEmail({
      subject: "Tes notifikasi Meeting AI",
      text: "Notifikasi email aktif. Kamu akan menerima email seperti ini jika ada meeting yang gagal diproses.",
      idempotencyKey: `test:${newToken()}`,
    });
    return { ok: true, message: `Terkirim ke ${process.env.NOTIFY_EMAIL}` };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : String(err) };
  }
}
