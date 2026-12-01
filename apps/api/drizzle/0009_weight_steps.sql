CREATE TABLE "weight_steps" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"deleted_at" timestamp with time zone,
	"server_version" bigint NOT NULL,
	"equipment" text NOT NULL,
	"weight_unit" text NOT NULL,
	"step" double precision NOT NULL
);
--> statement-breakpoint
CREATE INDEX "weight_steps_user_version_idx" ON "weight_steps" USING btree ("user_id","server_version");