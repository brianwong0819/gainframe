CREATE TABLE "client_error_counts" (
	"user_id" text NOT NULL,
	"day" date NOT NULL,
	"entries" integer NOT NULL,
	CONSTRAINT "client_error_counts_user_id_day_pk" PRIMARY KEY("user_id","day")
);
