import { z } from 'zod'

import { muscleGroupSchema } from './exercise.ts'
import { factNameSchema, factSchema, type Fact, referenceIssues } from './plateau-analysis.ts'
import { phaseSchema } from './profile.ts'
import { localDateSchema, syncedRowSchema } from './row.ts'

// The weekly report (M5-06, "Prompts" in docs/ai.md): code computes a
// snapshot of one week, Monday to Sunday in the user's time zone; the model
// writes the report in words that refer to the snapshot's facts as `{name}`,
// and code fills in the values, as for the plateau analysis.

const trainedMuscleSchema = muscleGroupSchema.exclude(['full_body'])

export const weeklySnapshotSchema = z.strictObject({
  // Monday and Sunday of the reported week.
  weekStart: localDateSchema,
  weekEnd: localDateSchema,
  phase: phaseSchema.nullable(),
  // Each group trained in the week, with the zone of its sets.
  zones: z.partialRecord(
    trainedMuscleSchema,
    z.enum(['indirect', 'low', 'effective', 'target', 'high']),
  ),
  // What the weight gained likely is, in the report of the week whose
  // measurements showed it (`newGainReading`, M5-10); its figures are the
  // `gain_*` facts.
  gain: z.enum(['muscle', 'waist']).optional(),
  // The week before had lighter workouts (M9-10), so it has no `*_prev` facts:
  // the lighter week ended with it, or ran on into this one.
  afterLighterWeek: z.enum(['ended', 'ranOn']).optional(),
  facts: z.record(factNameSchema, factSchema),
})
export type WeeklySnapshot = z.infer<typeof weeklySnapshotSchema>

// One language's text: the week in a few sentences, and one focus for the next.
// The limits count the references as written: in four English sentences their
// names alone take about 250 characters (L-142).
const reportTextSchema = z.strictObject({
  summary: z.string().min(1).max(1200),
  next: z.string().min(1).max(400),
})

export const weeklyReportSchema = z.strictObject({
  zh: reportTextSchema,
  en: reportTextSchema,
})
export type WeeklyReport = z.infer<typeof weeklyReportSchema>

/**
 * The model's reply for a snapshot: the report, with every text checked by
 * `referenceIssues`, so an invalid reply is retried once (docs/ai.md).
 */
export function weeklyReportReplySchema(facts: Readonly<Record<string, Fact>>) {
  return weeklyReportSchema.superRefine((report, context) => {
    for (const locale of ['zh', 'en'] as const) {
      for (const part of ['summary', 'next'] as const) {
        for (const message of referenceIssues(report[locale][part], facts)) {
          context.addIssue({ code: 'custom', path: [locale, part], message })
        }
      }
    }
  })
}

// A stored report as the device pulls it: written by the server's weekly job,
// never pushed (`pulledRowSchemas` in sync.ts). `report` is null for a user
// outside the `ai` group, who sees the figures alone, and when the model
// call failed.
export const weeklySummaryRowSchema = syncedRowSchema.extend({
  weekStart: localDateSchema,
  snapshot: weeklySnapshotSchema,
  report: weeklyReportSchema.nullable(),
  model: z.string().nullable(),
  promptVersion: z.int().positive().nullable(),
})
export type WeeklySummaryRow = z.infer<typeof weeklySummaryRowSchema>
