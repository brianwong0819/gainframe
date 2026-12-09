CREATE TABLE "progression_settings" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"deleted_at" timestamp with time zone,
	"server_version" bigint NOT NULL,
	"enabled" boolean NOT NULL,
	"top_workouts" integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX "progression_settings_user_version_idx" ON "progression_settings" USING btree ("user_id","server_version");