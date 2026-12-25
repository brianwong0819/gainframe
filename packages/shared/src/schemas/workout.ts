import { z } from 'zod'

import { restSecondsSchema } from './exercise.ts'
import { planNoteSchema } from './plan.ts'
import { instantSchema, localDateSchema, syncedRowSchema } from './row.ts'

export const workoutSchema = syncedRowSchema
  .extend({
    startedAt: instantSchema,
    endedAt: instantSchema.nullable(),
    // The plan day this workout followed; null for a workout started empty.
    planDayId: z.uuid().nullable(),
    localDate: localDateSchema,
    note: z.string().max(2000).nullable(),
    // The rest after the last completed set (M1-06): when it started and when
    // it ends, both null when no rest is running. The end stays set after it
    // passes until the user dismisses the cue, so a relaunch can show the rest
    // as overdue. Kept on the row, not in memory, because iOS may end the app
    // between sets.
    restStartedAt: instantSchema.nullable(),
    restEndsAt: instantSchema.nullable(),
  })
  .refine(
    (workout) =>
      workout.endedAt === null || Date.parse(workout.endedAt) >= Date.parse(workout.startedAt),
    { error: 'A workout cannot end before it starts', path: ['endedAt'] },
  )
  .refine(
    (workout) =>
      workout.restStartedAt === null
        ? workout.restEndsAt === null
        : workout.restEndsAt !== null &&
          Date.parse(workout.restEndsAt) >= Date.parse(workout.restStartedAt),
    { error: 'A rest needs a start and an end no earlier than it', path: ['restEndsAt'] },
  )

// warmup: preparation, never counted. working: a normal set. drop: a reduced-weight
// set straight after another. failure: a working set taken to failure.
// The unit a weight is shown and typed in. Weights are always stored in kg;
// some gyms label plates and machine stacks in pounds.
export const weightUnitSchema = z.enum(['kg', 'lb'])

export const setKindSchema = z.enum(['warmup', 'working', 'drop', 'failure'])

// One exercise slot in a workout, mirroring a plan item: its order in the
// workout, its superset group (items sharing a group alternate; null means
// standalone) and the user's note for that exercise in this workout. The same
// exercise may appear twice in one workout as two slots. A slot started from a
// plan copies the item's rep range and rest, so later edits to the plan do not
// change past workouts; all three are null for an exercise added by hand, and
// `restS` is also null when the item uses the exercise's default rest.
// `planNote` copies the item's note the same way (null without one); `note` is
// the user's own note for this workout only.
export const workoutExerciseSchema = syncedRowSchema
  .extend({
    workoutId: z.uuid(),
    exerciseId: z.uuid(),
    position: z.int().min(0),
    supersetGroup: z.int().min(0).nullable(),
    note: z.string().max(500).nullable(),
    repsMin: z.int().min(1).max(100).nullable(),
    repsMax: z.int().min(1).max(100).nullable(),
    restS: restSecondsSchema.nullable(),
    planNote: planNoteSchema.nullable(),
  })
  .refine(
    (slot) => slot.repsMin === null || slot.repsMax === null || slot.repsMin <= slot.repsMax,
    { error: 'The rep range cannot end below its start', path: ['repsMax'] },
  )

// One set. `completedAt` is null while the set is planned but not yet done.
// `workoutId` and `exerciseId` copy the slot's values, so history and "last time"
// can query sets by exercise directly. `workoutId` never changes; `exerciseId`
// changes only together with the slot's, when what was logged belongs to another
// exercise (M1-35). The rows keep their IDs then: with new rows for old, an edit
// still waiting on another device would bring the deleted set back beside its copy.
// A set may move to another slot of the same exercise (a split superset, M9-08).
// `position` orders the sets within their slot. For a bodyweight exercise
// `weightKg` is the added load (0 = bodyweight only). A timed or cardio set
// (M1-14) has 0 reps and its time in `durationS`; a cardio set also has 0 kg
// and may have a distance, the machine's level and the machine's energy
// figure, and optionally the average heart rate, the incline and the floors
// climbed (cardio only). All are null on a weight-and-reps set
// (`setFitsLogType`).
export const workoutSetSchema = syncedRowSchema.extend({
  workoutExerciseId: z.uuid(),
  workoutId: z.uuid(),
  exerciseId: z.uuid(),
  position: z.int().min(0),
  kind: setKindSchema,
  weightKg: z.number().min(0).max(1000),
  reps: z.int().min(0).max(1000),
  rpe: z.number().min(1).max(10).multipleOf(0.5).nullable(),
  completedAt: instantSchema.nullable(),
  durationS: z.int().min(1).max(86_400).nullable(),
  distanceM: z.number().positive().max(1_000_000).nullable(),
  level: z.number().min(0).max(100).nullable(),
  energyKcal: z.int().min(0).max(10_000).nullable(),
  avgHeartRateBpm: z.int().min(30).max(250).nullable(),
  inclinePct: z.number().min(0).max(40).nullable(),
  floors: z.int().min(0).max(10_000).nullable(),
})

export type Workout = z.infer<typeof workoutSchema>
export type WorkoutExercise = z.infer<typeof workoutExerciseSchema>
export type SetKind = z.infer<typeof setKindSchema>
export type WorkoutSet = z.infer<typeof workoutSetSchema>
export type WeightUnit = z.infer<typeof weightUnitSchema>
