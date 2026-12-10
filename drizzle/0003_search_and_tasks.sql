CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE TABLE "completed_action_items" (
	"meeting_id" uuid NOT NULL,
	"task_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "completed_action_items_meeting_id_task_key_pk" PRIMARY KEY("meeting_id","task_key")
);
--> statement-breakpoint
ALTER TABLE "completed_action_items" ADD CONSTRAINT "completed_action_items_meeting_id_meetings_id_fk" FOREIGN KEY ("meeting_id") REFERENCES "public"."meetings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "transcript_segments_text_trgm_idx" ON "transcript_segments" USING gin ("text" gin_trgm_ops);