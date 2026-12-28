ALTER TABLE "sync_state" ADD COLUMN "stored_bytes" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
-- The size of what each account holds already; pushes keep it current from here.
UPDATE "sync_state" SET "stored_bytes" = "held"."bytes" FROM (
	SELECT "user_id", sum("size") AS "bytes" FROM (
	SELECT "user_id", pg_column_size("exercises".*) AS "size" FROM "exercises"
	UNION ALL SELECT "user_id", pg_column_size("plans".*) AS "size" FROM "plans"
	UNION ALL SELECT "user_id", pg_column_size("plan_days".*) AS "size" FROM "plan_days"
	UNION ALL SELECT "user_id", pg_column_size("plan_items".*) AS "size" FROM "plan_items"
	UNION ALL SELECT "user_id", pg_column_size("workouts".*) AS "size" FROM "workouts"
	UNION ALL SELECT "user_id", pg_column_size("workout_exercises".*) AS "size" FROM "workout_exercises"
	UNION ALL SELECT "user_id", pg_column_size("workout_sets".*) AS "size" FROM "workout_sets"
	UNION ALL SELECT "user_id", pg_column_size("meals".*) AS "size" FROM "meals"
	UNION ALL SELECT "user_id", pg_column_size("meal_items".*) AS "size" FROM "meal_items"
	UNION ALL SELECT "user_id", pg_column_size("profiles".*) AS "size" FROM "profiles"
	UNION ALL SELECT "user_id", pg_column_size("body_metrics".*) AS "size" FROM "body_metrics"
	UNION ALL SELECT "user_id", pg_column_size("foods".*) AS "size" FROM "foods"
	UNION ALL SELECT "user_id", pg_column_size("exercise_units".*) AS "size" FROM "exercise_units"
	UNION ALL SELECT "user_id", pg_column_size("weight_steps".*) AS "size" FROM "weight_steps"
	UNION ALL SELECT "user_id", pg_column_size("dismissals".*) AS "size" FROM "dismissals"
	UNION ALL SELECT "user_id", pg_column_size("progression_settings".*) AS "size" FROM "progression_settings"
	UNION ALL SELECT "user_id", pg_column_size("fact_corrections".*) AS "size" FROM "fact_corrections"
	UNION ALL SELECT "user_id", pg_column_size("body_measurements".*) AS "size" FROM "body_measurements"
	UNION ALL SELECT "user_id", pg_column_size("lighter_weeks".*) AS "size" FROM "lighter_weeks"
	UNION ALL SELECT "user_id", pg_column_size("exercise_bars".*) AS "size" FROM "exercise_bars"
	UNION ALL SELECT "user_id", pg_column_size("weight_goals".*) AS "size" FROM "weight_goals"
	) AS "rows" GROUP BY "user_id"
) AS "held" WHERE "sync_state"."user_id" = "held"."user_id";
