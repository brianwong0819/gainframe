CREATE TABLE "fact_corrections" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"deleted_at" timestamp with time zone,
	"server_version" bigint NOT NULL,
	"correction" jsonb NOT NULL
);
--> statement-breakpoint
CREATE INDEX "fact_corrections_user_version_idx" ON "fact_corrections" USING btree ("user_id","server_version");