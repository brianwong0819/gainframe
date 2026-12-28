import { z } from 'zod'

import { muscleGroupSchema } from './exercise.ts'
import { phaseSchema } from './profile.ts'
import { localDateSchema, syncedRowSchema } from './row.ts'

// The plateau analysis (M5-05, "Prompts" in docs/ai.md): code computes a
// snapshot of the plateau and the training and eating around it; the model
// explains it in words that refer to the snapshot's facts as `{name}`, and
// code fills in the values. The model never writes a number itself. The
// weekly report (M5-06, weekly-summary.ts) uses the same facts.

// How a fact's value is written when it is filled in. `*Delta` values carry
// their sign.
export const factUnitSchema = z.enum([
  'kg',
  'lb',
  'reps',
  'sets',
  'weeks',
  'workouts',
  'days',
  'g',
  'kcal',
  'records',
  'pct',
  'kcalDelta',
  'kgDelta',
  'cmDelta',
  'pctDelta',
])
export type FactUnit = z.infer<typeof factUnitSchema>

export const factNameSchema = z.string().regex(/^[a-z][a-z0-9_]*$/)

export const factSchema = z.strictObject({ value: z.number(), unit: factUnitSchema })
export type Fact = z.infer<typeof factSchema>

const trainedMuscleSchema = muscleGroupSchema.exclude(['full_body'])

export const plateauSnapshotSchema = z.strictObject({
  exerciseId: z.string(),
  // The day of the best workout: one analysis per exercise and plateau.
  bestDate: localDateSchema,
  // Estimated 1RM, or the most reps of a bodyweight exercise.
  measure: z.enum(['e1rm', 'reps']),
  // The rule's suggestion on the plateau card (`plateauAdvice`).
  advice: z.enum(['moreSets', 'lighterWeek', 'dropLoad', 'harder']),
  // For `lighterWeek`: over the target zone, or inside it.
  adviceReason: z.enum(['high', 'enough']).nullable(),
  // The exercise's primary group; null for a full-body exercise.
  muscle: trainedMuscleSchema.nullable(),
  // Each group trained in the span, with the zone of its weekly sets.
  zones: z.partialRecord(
    trainedMuscleSchema,
    z.enum(['indirect', 'low', 'effective', 'target', 'high']),
  ),
  phase: phaseSchema.nullable(),
  facts: z.record(factNameSchema, factSchema),
})
export type PlateauSnapshot = z.infer<typeof plateauSnapshotSchema>

// One language's text: why the lift stalled, and the one next step. The limits
// count the references as written ({target_rate_min_pct}), not the figures.
const analysisTextSchema = z.strictObject({
  why: z.string().min(1).max(800),
  next: z.string().min(1).max(400),
})

export const plateauAnalysisSchema = z.strictObject({
  zh: analysisTextSchema,
  en: analysisTextSchema,
})
export type PlateauAnalysis = z.infer<typeof plateauAnalysisSchema>

// A stored analysis as the device pulls it: written by the server's plateau
// job, never pushed (`pulledRowSchemas` in sync.ts). `analysis` is null when
// the model call failed; `bestDate` matches the plateau's best workout, so
// the device shows it only while that plateau holds.
export const plateauAnalysisRowSchema = syncedRowSchema.extend({
  exerciseId: z.uuid(),
  bestDate: localDateSchema,
  localDate: localDateSchema,
  snapshot: plateauSnapshotSchema,
  analysis: plateauAnalysisSchema.nullable(),
  model: z.string().nullable(),
  promptVersion: z.int().positive().nullable(),
})
export type PlateauAnalysisRow = z.infer<typeof plateauAnalysisRowSchema>

const REFERENCE = /\{([^{}]*)\}/g

/**
 * What is wrong with a text's references to `facts`: a name the snapshot
 * does not have, a stray brace, or a digit outside a reference. Empty when
 * the text is fine.
 */
export function referenceIssues(text: string, facts: Readonly<Record<string, Fact>>): string[] {
  const issues: string[] = []
  for (const [, name = ''] of text.matchAll(REFERENCE)) {
    if (!Object.hasOwn(facts, name)) issues.push(`unknown reference {${name}}`)
  }
  const rest = text.replace(REFERENCE, '')
  if (/[{}]/.test(rest)) issues.push('a brace outside a reference')
  if (/\p{Nd}/u.test(rest)) issues.push('a number written outside a reference')
  return issues
}

/**
 * The model's reply for a snapshot: the analysis, with every text checked by
 * `referenceIssues`, so an invalid reply is retried once (docs/ai.md).
 */
export function plateauAnalysisReplySchema(facts: Readonly<Record<string, Fact>>) {
  return plateauAnalysisSchema.superRefine((analysis, context) => {
    for (const locale of ['zh', 'en'] as const) {
      for (const part of ['why', 'next'] as const) {
        for (const message of referenceIssues(analysis[locale][part], facts)) {
          context.addIssue({ code: 'custom', path: [locale, part], message })
        }
      }
    }
  })
}
