CREATE TABLE "dismissals" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"deleted_at" timestamp with time zone,
	"server_version" bigint NOT NULL,
	"card" text NOT NULL,
	"local_date" date NOT NULL
);
--> statement-breakpoint
CREATE INDEX "dismissals_user_version_idx" ON "dismissals" USING btree ("user_id","server_version");