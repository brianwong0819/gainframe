ALTER TABLE "exercises" ADD COLUMN "log_type" text DEFAULT 'weight_reps' NOT NULL;--> statement-breakpoint
ALTER TABLE "workout_sets" ADD COLUMN "duration_s" integer;--> statement-breakpoint
ALTER TABLE "workout_sets" ADD COLUMN "distance_m" double precision;--> statement-breakpoint
ALTER TABLE "workout_sets" ADD COLUMN "level" double precision;--> statement-breakpoint
ALTER TABLE "workout_sets" ADD COLUMN "energy_kcal" integer;