CREATE TABLE "plateau_analyses" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"deleted_at" timestamp with time zone,
	"server_version" bigint NOT NULL,
	"exercise_id" uuid NOT NULL,
	"best_date" date NOT NULL,
	"local_date" date NOT NULL,
	"snapshot" jsonb NOT NULL,
	"analysis" jsonb,
	"model" text,
	"prompt_version" integer
);
--> statement-breakpoint
CREATE INDEX "plateau_analyses_user_version_idx" ON "plateau_analyses" USING btree ("user_id","server_version");--> statement-breakpoint
CREATE UNIQUE INDEX "plateau_analyses_user_exercise_best_idx" ON "plateau_analyses" USING btree ("user_id","exercise_id","best_date");