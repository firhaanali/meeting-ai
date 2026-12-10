import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const appUser = pgTable("app_user", {
  id: uuid("id").primaryKey().defaultRandom(),
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: createdAt(),
});

export const sessions = pgTable("sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => appUser.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
});

export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ip: text("ip").notNull(),
    success: boolean("success").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("login_attempts_ip_created_idx").on(t.ip, t.createdAt)],
);

export const apiTokens = pgTable("api_tokens", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: createdAt(),
});

export const meetingSource = pgEnum("meeting_source", ["upload", "ios_shortcut", "extension"]);
export const meetingStatus = pgEnum("meeting_status", ["uploaded", "processing", "done", "failed"]);

export const meetings = pgTable(
  "meetings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: text("title").notNull(),
    // true until the user sets a title; the AI title suggestion may replace it.
    autoTitle: boolean("auto_title").notNull().default(true),
    source: meetingSource("source").notNull(),
    recordedAt: timestamp("recorded_at", { withTimezone: true }),
    durationMs: integer("duration_ms"),
    status: meetingStatus("status").notNull().default("uploaded"),
    currentStep: text("current_step"),
    error: text("error"),
    language: text("language").notNull().default("id"),
    workflowRunId: text("workflow_run_id"),
    speechCostUsd: numeric("speech_cost_usd", { precision: 10, scale: 4 }),
    // Exempts the original audio from automatic deletion after AUDIO_RETENTION_DAYS.
    keepAudio: boolean("keep_audio").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("meetings_created_idx").on(t.createdAt)],
);

export const audioFiles = pgTable("audio_files", {
  id: uuid("id").primaryKey().defaultRandom(),
  meetingId: uuid("meeting_id")
    .notNull()
    .references(() => meetings.id, { onDelete: "cascade" }),
  blobPathname: text("blob_pathname").notNull(),
  contentType: text("content_type").notNull(),
  sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
  channels: integer("channels").notNull().default(1),
  createdAt: createdAt(),
});

export const speechJobs = pgTable(
  "speech_jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    meetingId: uuid("meeting_id")
      .notNull()
      .references(() => meetings.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    providerJobId: text("provider_job_id").notNull(),
    status: text("status").notNull(), // running | done | failed
    rawResultPathname: text("raw_result_pathname"),
    createdAt: createdAt(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [index("speech_jobs_meeting_idx").on(t.meetingId)],
);

export const persons = pgTable("persons", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  notes: text("notes"),
  isOwner: boolean("is_owner").notNull().default(false),
  createdAt: createdAt(),
});

// ignored = mixed/unclear voice; never used as a voice sample.
export const matchStatus = pgEnum("match_status", ["auto", "suggested", "confirmed", "unknown", "ignored"]);

export const meetingSpeakers = pgTable(
  "meeting_speakers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    meetingId: uuid("meeting_id")
      .notNull()
      .references(() => meetings.id, { onDelete: "cascade" }),
    clusterLabel: text("cluster_label").notNull(),
    displayIndex: integer("display_index").notNull(),
    channel: text("channel"),
    personId: uuid("person_id").references(() => persons.id, { onDelete: "set null" }),
    matchStatus: matchStatus("match_status").notNull().default("unknown"),
    matchScore: numeric("match_score", { precision: 5, scale: 4 }),
    speakerIdentifiers: jsonb("speaker_identifiers").$type<string[]>(),
  },
  (t) => [uniqueIndex("meeting_speakers_cluster_idx").on(t.meetingId, t.clusterLabel)],
);

export type Word = [startMs: number, endMs: number, text: string];

export const transcriptSegments = pgTable(
  "transcript_segments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    meetingId: uuid("meeting_id")
      .notNull()
      .references(() => meetings.id, { onDelete: "cascade" }),
    seq: integer("seq").notNull(),
    meetingSpeakerId: uuid("meeting_speaker_id").references(() => meetingSpeakers.id, {
      onDelete: "set null",
    }),
    startMs: integer("start_ms").notNull(),
    endMs: integer("end_ms").notNull(),
    text: text("text").notNull(),
    words: jsonb("words_json").$type<Word[]>().notNull(),
  },
  (t) => [
    uniqueIndex("transcript_segments_seq_idx").on(t.meetingId, t.seq),
    index("transcript_segments_text_trgm_idx").using("gin", t.text.op("gin_trgm_ops")),
  ],
);

export const summaries = pgTable(
  "summaries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    meetingId: uuid("meeting_id")
      .notNull()
      .references(() => meetings.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    llmModel: text("llm_model").notNull(),
    content: jsonb("content_json").notNull(),
    promptTokens: integer("prompt_tokens").notNull(),
    completionTokens: integer("completion_tokens").notNull(),
    costUsd: numeric("cost_usd", { precision: 10, scale: 6 }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("summaries_version_idx").on(t.meetingId, t.version)],
);

export const vocabularyTerms = pgTable(
  "vocabulary_terms",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    term: text("term").notNull(),
    soundsLike: text("sounds_like").array().notNull().default([]),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("vocabulary_terms_term_idx").on(sql`lower(${t.term})`)],
);

// Action items live in the summary JSON; completion is keyed by normalized task text so it survives re-renders.
export const completedActionItems = pgTable(
  "completed_action_items",
  {
    meetingId: uuid("meeting_id")
      .notNull()
      .references(() => meetings.id, { onDelete: "cascade" }),
    taskKey: text("task_key").notNull(),
    completedAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.meetingId, t.taskKey] })],
);
