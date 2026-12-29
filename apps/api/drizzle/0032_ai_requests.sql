ALTER TABLE "sync_state" ADD COLUMN "ai_requested_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "sync_state" ADD COLUMN "ai_declined_at" timestamp with time zone;