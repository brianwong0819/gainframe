CREATE TABLE "weight_goals" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"deleted_at" timestamp with time zone,
	"server_version" bigint NOT NULL,
	"goal_kg" double precision NOT NULL,
	"start_kg" double precision NOT NULL
);
--> statement-breakpoint
CREATE INDEX "weight_goals_user_version_idx" ON "weight_goals" USING btree ("user_id","server_version");