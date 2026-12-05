CREATE TABLE "weekly_summaries" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"deleted_at" timestamp with time zone,
	"server_version" bigint NOT NULL,
	"week_start" date NOT NULL,
	"snapshot" jsonb NOT NULL,
	"report" jsonb,
	"model" text,
	"prompt_version" integer
);
--> statement-breakpoint
CREATE INDEX "weekly_summaries_user_version_idx" ON "weekly_summaries" USING btree ("user_id","server_version");--> statement-breakpoint
CREATE UNIQUE INDEX "weekly_summaries_user_week_idx" ON "weekly_summaries" USING btree ("user_id","week_start");