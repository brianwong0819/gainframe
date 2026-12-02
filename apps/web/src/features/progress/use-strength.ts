'use client'

import {
  addDays,
  type CustomWeightSteps,
  domainConfig,
  type Exercise,
  latestSlots,
  type LocalDate,
  type MuscleVolume,
  muscleVolume,
  type Plateau,
  type PlateauAdvice,
  plateauAdvice,
  plateauOf,
  type StrengthMeasure,
  type StrengthPoint,
  strengthHistory,
  type TrainedMuscle,
  type Workout,
  type WorkoutExercise,
  type WorkoutSet,
  type WeightUnit,
  weightStepFor,
} from '@gainframe/shared'

import { db, weightSteps, weightUnits } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'
import type { LibraryEntry } from '@/features/exercises/library'
import { isBodyweight } from '@/features/workout/exercise-info'

import { muscleMap } from './use-muscle-week'

const readStrengthData = async () => {
  const [workouts, sets, slots, custom, units, steps] = await Promise.all([
    db.workouts.filter((workout) => workout.deletedAt === null).toArray(),
    db.workoutSets.filter((set) => set.deletedAt === null && set.completedAt !== null).toArray(),
    db.workoutExercises.filter((slot) => slot.deletedAt === null).toArray(),
    db.exercises.toArray(),
    weightUnits.all(),
    weightSteps.all(),
  ])
  return { workouts, sets, slots, custom, units, steps }
}

export interface StrengthData {
  workouts: Workout[]
  sets: WorkoutSet[]
  // Exercise slots, for the rep range each workout followed.
  slots: WorkoutExercise[]
  // The user's own exercises, deleted ones included, for naming.
  custom: Exercise[]
  // Exercise ID to unit, for exercises not shown in kg.
  units: Map<string, WeightUnit>
  // Weight steps set in Settings.
  steps: CustomWeightSteps
}

// Workouts, completed sets, the user's exercises and weight units for the
// strength charts, kept current; undefined while loading.
export function useStrengthData(): StrengthData | undefined {
  return useLiveQuery(readStrengthData)
}

// The strength charts cover the last twelve weeks, or every workout when fewer
// than two fall inside them, so an exercise done twice long ago still draws.
export const SPAN_DAYS = 84

export function strengthSpan(
  data: StrengthData,
  exerciseId: string,
  measure: StrengthMeasure,
  today: LocalDate,
): { all: StrengthPoint[]; points: StrengthPoint[]; from: LocalDate } {
  const all = strengthHistory({ exerciseId, workouts: data.workouts, sets: data.sets, measure })
  const start = addDays(today, 1 - SPAN_DAYS)
  const recent = all.filter(({ localDate }) => localDate >= start)
  const points = recent.length >= 2 ? recent : all
  return { all, points, from: points[0]?.localDate ?? start }
}

/**
 * Sets per muscle group over the plateau rule's window, ending today, which
 * every exercise's suggestion reads ("Plateau verdict" in docs/design-system.md).
 */
export function plateauVolume(
  data: StrengthData,
  today: LocalDate,
): Record<TrainedMuscle, MuscleVolume> {
  const muscles = muscleMap(data.custom)
  const from = addDays(today, 1 - domainConfig.plateau.volumeDays)
  return muscleVolume({ workouts: data.workouts, sets: data.sets, muscles, from, to: today })
}

export interface PlateauVerdict {
  plateau: Plateau
  advice: PlateauAdvice
  unit: WeightUnit
}

/**
 * The plateau and its suggestion for an exercise whose estimated 1RM history
 * is `points`; null when it is not flat. A bodyweight exercise, measured in
 * reps, is never judged.
 */
export function plateauVerdict(input: {
  data: StrengthData
  entry: LibraryEntry
  points: readonly StrengthPoint[]
  volume: Record<TrainedMuscle, MuscleVolume>
  today: LocalDate
}): PlateauVerdict | null {
  const { data, entry } = input
  if (isBodyweight(entry.equipment)) return null
  const plateau = plateauOf(input.points, input.today)
  if (plateau === null) return null
  const unit = data.units.get(entry.id) ?? 'kg'
  const slots = latestSlots({
    exerciseId: entry.id,
    workouts: data.workouts,
    slots: data.slots,
    sets: data.sets,
    count: domainConfig.plateau.stuckWorkouts,
  })
  const advice = plateauAdvice({
    muscle: entry.muscle === 'full_body' ? null : entry.muscle,
    volume: input.volume,
    slots,
    step: weightStepFor(entry.equipment, unit, data.steps),
    unit,
  })
  return { plateau, advice, unit }
}
