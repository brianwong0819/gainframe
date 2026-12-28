ALTER TABLE "ai_usage" ADD COLUMN "cost_micro_usd" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "sync_state" ADD COLUMN "backup_paused_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "sync_state" ADD COLUMN "last_seen_at" timestamp with time zone;--> statement-breakpoint
-- Every call so far used Claude Haiku 5.5, whose list price is 0.1 USD per million
-- input tokens and 0.5 per million output tokens; cached input was not counted.
UPDATE "ai_usage" SET "cost_micro_usd" = round("input_tokens" * 0.1 + "output_tokens" * 0.5);
