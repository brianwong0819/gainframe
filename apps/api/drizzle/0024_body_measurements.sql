CREATE TABLE "body_measurements" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"deleted_at" timestamp with time zone,
	"server_version" bigint NOT NULL,
	"measured_at" timestamp with time zone NOT NULL,
	"local_date" date NOT NULL,
	"site" text NOT NULL,
	"value_cm" double precision NOT NULL
);
--> statement-breakpoint
CREATE INDEX "body_measurements_user_version_idx" ON "body_measurements" USING btree ("user_id","server_version");