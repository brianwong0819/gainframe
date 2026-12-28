import { z } from 'zod'

import { syncConfig } from '../config.ts'
import { bodyMeasurementSchema } from './body-measurement.ts'
import { bodyMetricSchema } from './body-metric.ts'
import { dismissalSchema } from './dismissal.ts'
import { exerciseSchema } from './exercise.ts'
import { exerciseBarSchema } from './exercise-bar.ts'
import { exerciseUnitSchema } from './exercise-unit.ts'
import { factCorrectionSchema } from './fact-correction.ts'
import { foodSchema, mealItemSchema, mealSchema } from './food.ts'
import { planDaySchema, planItemSchema, planSchema } from './plan.ts'
import { lighterWeekSchema } from './lighter-week.ts'
import { plateauAnalysisRowSchema } from './plateau-analysis.ts'
import { profileSchema } from './profile.ts'
import { progressionSettingSchema } from './progression-setting.ts'
import { weeklySummaryRowSchema } from './weekly-summary.ts'
import { weightGoalSchema } from './weight-goal.ts'
import { weightStepSchema } from './weight-step.ts'
import { workoutExerciseSchema, workoutSchema, workoutSetSchema } from './workout.ts'

// The sync protocol (ADR-0003). The client sends its version in this header on
// every push and pull; the server answers one it no longer supports with
// `update_required`, so an old app asks to be updated instead of syncing.
// Version 2 (M3-01) adds the meal tables, version 3 (M3-02) the profile, and
// version 4 (M4-01) the profile's body fields and the body metrics, which an
// older app cannot read in a pull and would clear in a push. Version 5 (M3-11)
// adds the meal item source `table`, which an older app fails to parse.
// Version 6 (M3-12) adds the user's foods. Version 7 adds the plan's
// `activatedAt`, which an older app would clear in a push. Version 8 adds the
// per-exercise weight units, which an older app fails to parse in a pull.
// Version 9 (M4-01) adds the g/kg protein mode, which an older app fails to
// parse in a pull. Version 10 (M4-09) adds the user's weight steps, which an
// older app fails to parse in a pull. Version 11 (M5-01) adds the profile's
// `timeZone` and `kcalTargetSetAt`, which an older app would clear in a push.
// Version 12 (M5-03) adds the dismissed cards, which an older app fails to
// parse in a pull. Version 13 (M5-05) adds the plateau analyses, which an
// older app fails to parse in a pull. Version 14 (M5-06) adds the weekly
// summaries, which an older app fails to parse in a pull. Version 15 (M4-15)
// adds the progression setting, which an older app fails to parse in a pull.
// Version 16 adds the custom exercise's `cues`, which an older app would clear
// in a push. Version 17 (M1-14) adds the exercise's `logType` and the set's
// `durationS`, `distanceM`, `level` and `energyKcal`, which an older app would
// clear in a push. Version 18 adds the set's `avgHeartRateBpm`, `inclinePct`
// and `floors`, which an older app would clear in a push. Version 19 (M9-02)
// adds the fact corrections, which an older app fails to parse in a pull.
// Version 20 (M4-18) adds the body measurements, version 21 (M9-10) the lighter
// weeks and version 22 (M1-18) the bar weights, likewise. Version 23 (M4-20)
// adds the dismissed card `plateau` and its exercise, which an older app fails
// to parse in a pull. Version 24 allows longer weekly reports and plateau
// analyses, which an older app fails to parse in a pull. Version 25 (M4-26)
// adds the goal weight, likewise. Version 26 (M5-10) adds the weekly report's
// `gain`, `afterLighterWeek` and figures in cm, likewise.
export const SYNC_VERSION = 26
export const SYNC_VERSION_HEADER = 'x-gainframe-sync-version'

// Synced tables by their Dexie names; the server's Drizzle tables use the same keys.
export const syncedRowSchemas = {
  exercises: exerciseSchema,
  plans: planSchema,
  planDays: planDaySchema,
  planItems: planItemSchema,
  workouts: workoutSchema,
  workoutExercises: workoutExerciseSchema,
  workoutSets: workoutSetSchema,
  meals: mealSchema,
  mealItems: mealItemSchema,
  profiles: profileSchema,
  bodyMetrics: bodyMetricSchema,
  foods: foodSchema,
  exerciseUnits: exerciseUnitSchema,
  weightSteps: weightStepSchema,
  dismissals: dismissalSchema,
  progressionSettings: progressionSettingSchema,
  factCorrections: factCorrectionSchema,
  bodyMeasurements: bodyMeasurementSchema,
  lighterWeeks: lighterWeekSchema,
  exerciseBars: exerciseBarSchema,
  weightGoals: weightGoalSchema,
}

export const syncedTableNameSchema = z.object(syncedRowSchemas).keyof()

export type SyncedTableName = z.infer<typeof syncedTableNameSchema>

// Every table a pull returns: the synced tables, and those the server writes
// and a client never pushes (ADR-0003).
export const pulledRowSchemas = {
  ...syncedRowSchemas,
  plateauAnalyses: plateauAnalysisRowSchema,
  weeklySummaries: weeklySummaryRowSchema,
}

export const pulledTableNameSchema = z.object(pulledRowSchemas).keyof()

export type PulledTableName = z.infer<typeof pulledTableNameSchema>

// A row as it travels in a push or pull. A push checks `row` against the table's
// schema one row at a time, so one bad row is rejected without failing the batch.
// The server sets `userId` from the verified token; a value the client sends is
// replaced.
const syncedRowEnvelopeSchema = z.object({
  table: syncedTableNameSchema,
  row: z.record(z.string(), z.unknown()),
})

export const pushRequestSchema = z.object({
  rows: z.array(syncedRowEnvelopeSchema).min(1).max(syncConfig.pushBatchMax),
})

// invalid: the row fails its schema. clock_skew: `updatedAt` is further ahead
// of the server clock than `syncConfig.clockSkewMs`. not_owned: the ID belongs
// to another user. unknown_exercise: `exerciseId` is neither built in nor one
// of the user's exercises. account_full: the account has
// reached its size limit (`syncConfig.accountMbMax`). account_paused: the owner
// paused the account's backup (M2-17). An app older than the reason fails to
// parse it, keeps the rows queued and shows a failed backup. `issues` holds Zod issue
// paths, never values.
export const pushRejectionSchema = z.enum([
  'invalid',
  'clock_skew',
  'not_owned',
  'unknown_exercise',
  'account_full',
  'account_paused',
])

// One result per pushed row, in request order. applied: stored. ignored: the
// stored row is as new or newer (last writer wins; a replay is a no-op).
export const pushResultSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('applied') }),
  z.object({ status: z.literal('ignored') }),
  z.object({
    status: z.literal('rejected'),
    reason: pushRejectionSchema,
    issues: z.array(z.string()),
  }),
])

export const pushResponseSchema = z.object({ results: z.array(pushResultSchema) })

// Rows changed after `cursor`, in the order the server applied them. The client
// stores `cursor` once the page is applied and asks again while `more` is true.
export const pullResponseSchema = z.object({
  rows: z.array(z.object({ table: pulledTableNameSchema, row: z.record(z.string(), z.unknown()) })),
  cursor: z.int().min(0),
  more: z.boolean(),
})

export type PushRequest = z.infer<typeof pushRequestSchema>
export type PushRejection = z.infer<typeof pushRejectionSchema>
export type PushResult = z.infer<typeof pushResultSchema>
export type PushResponse = z.infer<typeof pushResponseSchema>
export type PullResponse = z.infer<typeof pullResponseSchema>
