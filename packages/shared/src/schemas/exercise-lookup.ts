import { z } from 'zod'

import {
  customExerciseCuesSchema,
  equipmentSchema,
  muscleGroupSchema,
  restSecondsSchema,
} from './exercise.ts'

// The exercise lookup (M1-16): the user types a name the library does not know
// and the model says which built-in exercise it is, or what a new one would be.

// Lookups per user and UTC day; adding exercises is rare.
export const EXERCISE_LOOKUPS_PER_DAY = 10

export const exerciseLookupRequestSchema = z.strictObject({
  name: z.string().trim().min(1).max(80),
})
export type ExerciseLookupRequest = z.infer<typeof exerciseLookupRequestSchema>

// How sure the model is. `low` asks the user to check the prefilled values.
export const lookupConfidenceSchema = z.enum(['high', 'low'])

// `builtIn`: the name is another name for a library exercise. `new`: the
// values for the new exercise form, which the user checks before saving.
// `unknown`: the name is not an exercise the model recognises.
export const exerciseLookupAnswerSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('builtIn'),
    exerciseId: z.uuidv7(),
    confidence: lookupConfidenceSchema,
  }),
  z.strictObject({
    kind: z.literal('new'),
    confidence: lookupConfidenceSchema,
    exercise: z.strictObject({
      nameZh: z.string().nullable(),
      nameEn: z.string().nullable(),
      muscle: muscleGroupSchema,
      secondaryMuscles: z.array(muscleGroupSchema),
      equipment: equipmentSchema,
      defaultRestS: restSecondsSchema,
      cues: customExerciseCuesSchema,
    }),
  }),
  z.strictObject({ kind: z.literal('unknown') }),
])
export type ExerciseLookupAnswer = z.infer<typeof exerciseLookupAnswerSchema>

export const exerciseLookupResponseSchema = z.strictObject({
  answer: exerciseLookupAnswerSchema,
  model: z.string(),
  promptVersion: z.int().positive(),
})
export type ExerciseLookupResponse = z.infer<typeof exerciseLookupResponseSchema>
