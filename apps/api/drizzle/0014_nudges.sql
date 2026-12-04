CREATE TABLE "nudges" (
	"user_id" text NOT NULL,
	"rule" text NOT NULL,
	"local_date" date NOT NULL,
	"snapshot" jsonb NOT NULL,
	"sent_at" timestamp with time zone NOT NULL,
	CONSTRAINT "nudges_user_id_rule_local_date_pk" PRIMARY KEY("user_id","rule","local_date")
);
