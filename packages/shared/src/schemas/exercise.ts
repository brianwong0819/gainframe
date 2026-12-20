import { z } from 'zod'

import { syncedRowSchema } from './row.ts'

export const muscleGroupSchema = z.enum([
  'chest',
  'back',
  'shoulders',
  'biceps',
  'triceps',
  'forearms',
  'quads',
  'hamstrings',
  'glutes',
  'calves',
  'core',
  'full_body',
])

export const equipmentSchema = z.enum([
  'barbell',
  'dumbbell',
  'machine',
  'cable',
  'kettlebell',
  'band',
  'bodyweight',
  'other',
])

// Compound exercises move several joints and get longer default rests.
export const mechanicSchema = z.enum(['compound', 'isolation'])

// What a set of the exercise records (M1-14). weight_reps: load and reps, every
// exercise before M1-14. duration: a hold or carry timed in seconds, its
// `weightKg` the added load as for a bodyweight exercise. cardio: time, with an
// optional distance, machine level and the machine's own energy figure.
export const logTypeSchema = z.enum(['weight_reps', 'duration', 'cardio'])

const exerciseNameSchema = z.string().trim().min(1).max(80)
export const restSecondsSchema = z.int().min(0).max(3600)

// Muscles an exercise also works: each at most once, never the primary one.
const secondaryMusclesSchema = z.array(muscleGroupSchema).max(muscleGroupSchema.options.length)
function secondaryAreDistinct(exercise: {
  muscle: MuscleGroup
  secondaryMuscles: readonly MuscleGroup[]
}): boolean {
  const { muscle, secondaryMuscles } = exercise
  return (
    !secondaryMuscles.includes(muscle) && new Set(secondaryMuscles).size === secondaryMuscles.length
  )
}
const secondaryIssue = {
  message: 'Secondary muscles are distinct and exclude the primary muscle',
  path: ['secondaryMuscles'],
}

const cueSchema = z.string().trim().min(1).max(80)

// Form cues for a custom exercise: up to three short lines in each language,
// written by the user or prefilled by the exercise lookup. A language may have
// none, as a custom exercise may have a name in one language only.
export const customExerciseCuesSchema = z.object({
  zh: z.array(cueSchema).max(3),
  en: z.array(cueSchema).max(3),
})

// A custom exercise. Built-in exercises are a constant with fixed IDs, not rows
// (ADR-0003). A custom exercise needs a name in at least one language.
export const exerciseSchema = syncedRowSchema
  .extend({
    nameZh: exerciseNameSchema.nullable(),
    nameEn: exerciseNameSchema.nullable(),
    muscle: muscleGroupSchema,
    secondaryMuscles: secondaryMusclesSchema,
    equipment: equipmentSchema,
    defaultRestS: restSecondsSchema,
    cues: customExerciseCuesSchema.nullable(),
    logType: logTypeSchema,
  })
  .refine((exercise) => exercise.nameZh !== null || exercise.nameEn !== null, {
    error: 'An exercise needs a Chinese or an English name',
    path: ['nameEn'],
  })
  .refine(secondaryAreDistinct, secondaryIssue)

// A built-in exercise: shipped as a constant with a fixed ID, never stored or synced
// (ADR-0003). `aliases` are extra search terms such as abbreviations ("RDL").
// `logType` is left out for a weight-and-reps exercise, which most are.
export const builtInExerciseSchema = z
  .object({
    id: z.uuidv7(),
    nameZh: exerciseNameSchema,
    nameEn: exerciseNameSchema,
    aliases: z.array(exerciseNameSchema),
    muscle: muscleGroupSchema,
    secondaryMuscles: secondaryMusclesSchema,
    equipment: equipmentSchema,
    mechanic: mechanicSchema,
    defaultRestS: restSecondsSchema,
    logType: logTypeSchema.optional(),
  })
  .refine(secondaryAreDistinct, secondaryIssue)

// Form cues for a built-in exercise: two or three short lines, the same ones in
// each language.
const cueListSchema = z.array(cueSchema).min(2).max(3)
export const exerciseCuesSchema = z
  .object({ zh: cueListSchema, en: cueListSchema })
  .refine((cues) => cues.zh.length === cues.en.length, {
    error: 'Both languages have the same number of cues',
    path: ['en'],
  })

export type MuscleGroup = z.infer<typeof muscleGroupSchema>
export type Equipment = z.infer<typeof equipmentSchema>
export type Exercise = z.infer<typeof exerciseSchema>
export type Mechanic = z.infer<typeof mechanicSchema>
export type LogType = z.infer<typeof logTypeSchema>
export type BuiltInExercise = z.infer<typeof builtInExerciseSchema>
export type ExerciseCues = z.infer<typeof exerciseCuesSchema>
export type CustomExerciseCues = z.infer<typeof customExerciseCuesSchema>
