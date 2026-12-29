// The server's copy of the synced tables (ADR-0003). Each table mirrors a row
// schema in @gainframe/shared column for column, plus `server_version`, which
// only the server writes; schema.test.ts checks that both name the same fields.
// Values are validated with those Zod schemas at the API boundary, so columns
// hold plain types (enums as text) and an added enum value needs no migration.
// No foreign keys: rows arrive in batches and may reference a parent from a
// later batch. Every query is scoped by `user_id`, the Cognito `sub`.
import {
  type AnyPgColumn,
  bigint,
  boolean,
  customType,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'

// An instant is a `timestamptz` read and written as the client's ISO string
// (`2026-11-08T14:40:26.000Z`), so rows go between the Zod schemas and the
// database unchanged. The driver hands Drizzle the Postgres text form, which
// `Date` parses.
const instant = customType<{ data: string; driverData: string }>({
  dataType: () => 'timestamp with time zone',
  fromDriver: (value) => new Date(value).toISOString(),
})

const syncedColumns = {
  id: uuid('id').primaryKey(),
  userId: text('user_id').notNull(),
  createdAt: instant('created_at').notNull(),
  updatedAt: instant('updated_at').notNull(),
  deletedAt: instant('deleted_at'),
  // The user's sync counter when the row was last applied; pulls page by it.
  serverVersion: bigint('server_version', { mode: 'number' }).notNull(),
}

// Pull reads `server_version > cursor` for one user, in order.
const pullIndex =
  (table: string) => (columns: { userId: AnyPgColumn; serverVersion: AnyPgColumn }) => [
    index(`${table}_user_version_idx`).on(columns.userId, columns.serverVersion),
  ]

export const exercises = pgTable(
  'exercises',
  {
    ...syncedColumns,
    nameZh: text('name_zh'),
    nameEn: text('name_en'),
    muscle: text('muscle').notNull(),
    secondaryMuscles: text('secondary_muscles').array().notNull(),
    equipment: text('equipment').notNull(),
    defaultRestS: integer('default_rest_s').notNull(),
    cues: jsonb('cues'),
    logType: text('log_type').notNull().default('weight_reps'),
  },
  pullIndex('exercises'),
)

export const plans = pgTable(
  'plans',
  {
    ...syncedColumns,
    name: text('name').notNull(),
    activatedAt: instant('activated_at'),
  },
  pullIndex('plans'),
)

export const planDays = pgTable(
  'plan_days',
  {
    ...syncedColumns,
    planId: uuid('plan_id').notNull(),
    name: text('name').notNull(),
    position: integer('position').notNull(),
  },
  pullIndex('plan_days'),
)

export const planItems = pgTable(
  'plan_items',
  {
    ...syncedColumns,
    planId: uuid('plan_id').notNull(),
    planDayId: uuid('plan_day_id').notNull(),
    exerciseId: uuid('exercise_id').notNull(),
    position: integer('position').notNull(),
    supersetGroup: integer('superset_group'),
    targetSets: integer('target_sets').notNull(),
    repsMin: integer('reps_min').notNull(),
    repsMax: integer('reps_max').notNull(),
    restS: integer('rest_s'),
    note: text('note'),
  },
  pullIndex('plan_items'),
)

export const workouts = pgTable(
  'workouts',
  {
    ...syncedColumns,
    startedAt: instant('started_at').notNull(),
    endedAt: instant('ended_at'),
    planDayId: uuid('plan_day_id'),
    localDate: date('local_date', { mode: 'string' }).notNull(),
    note: text('note'),
    restStartedAt: instant('rest_started_at'),
    restEndsAt: instant('rest_ends_at'),
  },
  pullIndex('workouts'),
)

export const workoutExercises = pgTable(
  'workout_exercises',
  {
    ...syncedColumns,
    workoutId: uuid('workout_id').notNull(),
    exerciseId: uuid('exercise_id').notNull(),
    position: integer('position').notNull(),
    supersetGroup: integer('superset_group'),
    note: text('note'),
    repsMin: integer('reps_min'),
    repsMax: integer('reps_max'),
    restS: integer('rest_s'),
    planNote: text('plan_note'),
  },
  pullIndex('workout_exercises'),
)

export const workoutSets = pgTable(
  'workout_sets',
  {
    ...syncedColumns,
    workoutExerciseId: uuid('workout_exercise_id').notNull(),
    workoutId: uuid('workout_id').notNull(),
    exerciseId: uuid('exercise_id').notNull(),
    position: integer('position').notNull(),
    kind: text('kind').notNull(),
    weightKg: doublePrecision('weight_kg').notNull(),
    reps: integer('reps').notNull(),
    rpe: doublePrecision('rpe'),
    completedAt: instant('completed_at'),
    durationS: integer('duration_s'),
    distanceM: doublePrecision('distance_m'),
    level: doublePrecision('level'),
    energyKcal: integer('energy_kcal'),
    avgHeartRateBpm: integer('avg_heart_rate_bpm'),
    inclinePct: doublePrecision('incline_pct'),
    floors: integer('floors'),
  },
  pullIndex('workout_sets'),
)

export const meals = pgTable(
  'meals',
  {
    ...syncedColumns,
    eatenAt: instant('eaten_at').notNull(),
    localDate: date('local_date', { mode: 'string' }).notNull(),
    mealType: text('meal_type').notNull(),
    name: text('name'),
    photoKey: text('photo_key'),
  },
  pullIndex('meals'),
)

export const mealItems = pgTable(
  'meal_items',
  {
    ...syncedColumns,
    mealId: uuid('meal_id').notNull(),
    position: integer('position').notNull(),
    name: text('name').notNull(),
    grams: doublePrecision('grams').notNull(),
    proteinG: doublePrecision('protein_g').notNull(),
    kcal: doublePrecision('kcal').notNull(),
    source: text('source').notNull(),
    aiRaw: jsonb('ai_raw'),
  },
  pullIndex('meal_items'),
)

export const profiles = pgTable(
  'profiles',
  {
    ...syncedColumns,
    proteinMode: text('protein_mode').notNull(),
    proteinValue: doublePrecision('protein_value').notNull(),
    kcalTarget: integer('kcal_target').notNull(),
    sex: text('sex'),
    birthYear: integer('birth_year'),
    heightCm: doublePrecision('height_cm'),
    activityLevel: text('activity_level'),
    phase: text('phase'),
    timeZone: text('time_zone'),
    kcalTargetSetAt: instant('kcal_target_set_at'),
  },
  pullIndex('profiles'),
)

export const bodyMetrics = pgTable(
  'body_metrics',
  {
    ...syncedColumns,
    measuredAt: instant('measured_at').notNull(),
    localDate: date('local_date', { mode: 'string' }).notNull(),
    weightKg: doublePrecision('weight_kg').notNull(),
    bodyFatPct: doublePrecision('body_fat_pct'),
    skeletalMuscleKg: doublePrecision('skeletal_muscle_kg'),
    fatMassKg: doublePrecision('fat_mass_kg'),
    source: text('source').notNull(),
  },
  pullIndex('body_metrics'),
)

// Body circumferences (M4-18): one row per site and day.
export const bodyMeasurements = pgTable(
  'body_measurements',
  {
    ...syncedColumns,
    measuredAt: instant('measured_at').notNull(),
    localDate: date('local_date', { mode: 'string' }).notNull(),
    site: text('site').notNull(),
    valueCm: doublePrecision('value_cm').notNull(),
  },
  pullIndex('body_measurements'),
)

export const foods = pgTable(
  'foods',
  {
    ...syncedColumns,
    tableId: text('table_id'),
    name: text('name').notNull(),
    proteinPer100G: doublePrecision('protein_per100_g').notNull(),
    kcalPer100G: doublePrecision('kcal_per100_g').notNull(),
    servings: jsonb('servings').notNull(),
  },
  pullIndex('foods'),
)

export const exerciseUnits = pgTable(
  'exercise_units',
  {
    ...syncedColumns,
    exerciseId: uuid('exercise_id').notNull(),
    weightUnit: text('weight_unit').notNull(),
  },
  pullIndex('exercise_units'),
)

export const weightSteps = pgTable(
  'weight_steps',
  {
    ...syncedColumns,
    equipment: text('equipment').notNull(),
    weightUnit: text('weight_unit').notNull(),
    step: doublePrecision('step').notNull(),
  },
  pullIndex('weight_steps'),
)

export const dismissals = pgTable(
  'dismissals',
  {
    ...syncedColumns,
    card: text('card').notNull(),
    exerciseId: uuid('exercise_id'),
    localDate: date('local_date', { mode: 'string' }).notNull(),
  },
  pullIndex('dismissals'),
)

export const progressionSettings = pgTable(
  'progression_settings',
  {
    ...syncedColumns,
    enabled: boolean('enabled').notNull(),
    topWorkouts: integer('top_workouts').notNull(),
  },
  pullIndex('progression_settings'),
)

// The user's correction of a learned fact (M9-02): `correction` is the shared
// `factCorrectionValueSchema`, tagged with the fact it corrects.
export const factCorrections = pgTable(
  'fact_corrections',
  {
    ...syncedColumns,
    correction: jsonb('correction').notNull(),
  },
  pullIndex('fact_corrections'),
)

// The bar weight the user set for an exercise in one unit (M1-18).
export const exerciseBars = pgTable(
  'exercise_bars',
  {
    ...syncedColumns,
    exerciseId: uuid('exercise_id').notNull(),
    weightUnit: text('weight_unit').notNull(),
    barWeight: doublePrecision('bar_weight').notNull(),
  },
  pullIndex('exercise_bars'),
)

// The goal weight (M4-26), one live row per user in meaning.
export const weightGoals = pgTable(
  'weight_goals',
  {
    ...syncedColumns,
    goalKg: doublePrecision('goal_kg').notNull(),
    startKg: doublePrecision('start_kg').notNull(),
  },
  pullIndex('weight_goals'),
)

// The lighter weeks (M9-10), both days included.
export const lighterWeeks = pgTable(
  'lighter_weeks',
  {
    ...syncedColumns,
    startsOn: date('starts_on', { mode: 'string' }).notNull(),
    endsOn: date('ends_on', { mode: 'string' }).notNull(),
  },
  pullIndex('lighter_weeks'),
)

// The plateau analysis (M5-05), written by the plateau job
// (apps/api/src/jobs/plateau.ts) and never pushed by a client: one row per
// exercise and plateau, keyed by the day of the best workout, so a stalled
// lift costs one model call. `snapshot` holds the facts the text refers to;
// `analysis` is the model's text with its references, null when the call
// failed, so the job does not pay for the same plateau again. It carries the
// synced columns so the device can pull it.
export const plateauAnalyses = pgTable(
  'plateau_analyses',
  {
    ...syncedColumns,
    exerciseId: uuid('exercise_id').notNull(),
    bestDate: date('best_date', { mode: 'string' }).notNull(),
    // The user's day when the plateau was analysed.
    localDate: date('local_date', { mode: 'string' }).notNull(),
    snapshot: jsonb('snapshot').notNull(),
    analysis: jsonb('analysis'),
    model: text('model'),
    promptVersion: integer('prompt_version'),
  },
  (table) => [
    ...pullIndex('plateau_analyses')(table),
    uniqueIndex('plateau_analyses_user_exercise_best_idx').on(
      table.userId,
      table.exerciseId,
      table.bestDate,
    ),
  ],
)

// Written by the weekly job (M5-06, apps/api/src/jobs/weekly.ts), pulled but
// never pushed: one row per user and reported week (`week_start`, its
// Monday). `report` is null for a user outside the `ai` group and when the
// model call failed.
export const weeklySummaries = pgTable(
  'weekly_summaries',
  {
    ...syncedColumns,
    weekStart: date('week_start', { mode: 'string' }).notNull(),
    snapshot: jsonb('snapshot').notNull(),
    report: jsonb('report'),
    model: text('model'),
    promptVersion: integer('prompt_version'),
  },
  (table) => [
    ...pullIndex('weekly_summaries')(table),
    uniqueIndex('weekly_summaries_user_week_idx').on(table.userId, table.weekStart),
  ],
)

// One row per user: the last `server_version` handed out, and the summed
// `pg_column_size` of the user's rows in `syncedTables`, which a push keeps
// current and checks against the account's limit (M2-15): `limit_mb`, which only
// the owner sets, by hand (docs/infra.md, "Account limits"), or
// `syncConfig.accountMbMax` where it is null (M2-16). While `backup_paused_at`
// is set, pushes are refused; `last_seen_at` is the last pull, to the hour (M2-17).
// `ai_requested_at` is an open request for AI, `ai_declined_at` the owner's last
// refusal (M6-08); one row per user, so a user has at most one request.
// A push locks this row (`UPDATE ... RETURNING`), which serializes one user's pushes
// (ADR-0003).
export const syncState = pgTable('sync_state', {
  userId: text('user_id').primaryKey(),
  serverVersion: bigint('server_version', { mode: 'number' }).notNull().default(0),
  storedBytes: bigint('stored_bytes', { mode: 'number' }).notNull().default(0),
  limitMb: integer('limit_mb'),
  backupPausedAt: instant('backup_paused_at'),
  lastSeenAt: instant('last_seen_at'),
  aiRequestedAt: instant('ai_requested_at'),
  aiDeclinedAt: instant('ai_declined_at'),
})

// Server-only, never synced: one row per user, day and AI feature, counting
// the calls made, their tokens and their list price. A call is counted before it
// is made, so the daily cap holds even when calls fail (apps/api/src/ai/usage.ts). `day` is
// the UTC date: a date sent by the client could be changed to reset the cap.
export const aiUsage = pgTable(
  'ai_usage',
  {
    userId: text('user_id').notNull(),
    day: date('day', { mode: 'string' }).notNull(),
    feature: text('feature').notNull(),
    calls: integer('calls').notNull(),
    inputTokens: integer('input_tokens').notNull().default(0),
    outputTokens: integer('output_tokens').notNull().default(0),
    costMicroUsd: integer('cost_micro_usd').notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.userId, table.day, table.feature] })],
)

// Server-only, never synced: the client error entries each user sent on a UTC
// day, those over the cap included (routes/client-errors.ts, M7-13).
export const clientErrorCounts = pgTable(
  'client_error_counts',
  {
    userId: text('user_id').notNull(),
    day: date('day', { mode: 'string' }).notNull(),
    entries: integer('entries').notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.day] })],
)

// Accounts deleted with DELETE /api/account (M2-10): only the opaque Cognito
// `sub`, never personal data. An access token stays valid for up to an hour
// after its user is deleted, so a push checks this table and refuses the
// user instead of recreating rows for an account that no longer exists.
export const deletedUsers = pgTable('deleted_users', {
  userId: text('user_id').primaryKey(),
  deletedAt: instant('deleted_at').notNull(),
})

// Server-only, never synced: one row per device that turned notifications on
// (M5-01). The push service's endpoint identifies the device's subscription; a
// device that signs in to another account moves its row to that user. Rows the
// push service reports gone (404 or 410) are deleted when a send finds them.
export const pushSubscriptions = pgTable(
  'push_subscriptions',
  {
    endpoint: text('endpoint').primaryKey(),
    userId: text('user_id').notNull(),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    // Where a tap on the notification opens the app.
    appUrl: text('app_url').notNull(),
    // The device's language for the server's own notifications; null from an
    // app before M5-03, read as the default.
    locale: text('locale'),
    createdAt: instant('created_at').notNull(),
    updatedAt: instant('updated_at').notNull(),
  },
  (table) => [index('push_subscriptions_user_idx').on(table.userId)],
)

// Server-only, never synced: the end of each user's running rest (M5-02),
// written by PUT /api/notifications/rest. The rest alarm job sends its push
// only while the row still holds the end it was started for, so a rest that
// moved or ended stops the job's push. The wording is the device's own.
export const restAlarms = pgTable('rest_alarms', {
  userId: text('user_id').primaryKey(),
  endsAt: instant('ends_at').notNull(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  updatedAt: instant('updated_at').notNull(),
})

// Server-only for now: one row per nudge sent, so a rule pushes at most once
// a day (M5-03). `rule` names the rule, `local_date` the user's day it was
// sent for, and `snapshot` the figures it was sent with. M5-05 adds the AI
// analysis and pulls the table to the device.
export const nudges = pgTable(
  'nudges',
  {
    userId: text('user_id').notNull(),
    rule: text('rule').notNull(),
    localDate: date('local_date', { mode: 'string' }).notNull(),
    snapshot: jsonb('snapshot').notNull(),
    sentAt: instant('sent_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.rule, table.localDate] })],
)

// The synced tables, keyed by the client's table names (`SyncedTableName` in
// the web app's Dexie schema).
export const syncedTables = {
  exercises,
  plans,
  planDays,
  planItems,
  workouts,
  workoutExercises,
  workoutSets,
  meals,
  mealItems,
  profiles,
  bodyMetrics,
  foods,
  exerciseUnits,
  weightSteps,
  dismissals,
  progressionSettings,
  factCorrections,
  bodyMeasurements,
  lighterWeeks,
  exerciseBars,
  weightGoals,
}

// Every table a pull reads (`pulledRowSchemas` in @gainframe/shared): the
// synced tables and the server-written ones a client never pushes.
export const pulledTables = { ...syncedTables, plateauAnalyses, weeklySummaries }
