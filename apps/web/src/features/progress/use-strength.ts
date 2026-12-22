'use client'

import {
  addDays,
  type CustomWeightSteps,
  type Exercise,
  exerciseMuscles,
  type LighterWeek,
  type LocalDate,
  type StrengthMeasure,
  type StrengthPoint,
  strengthHistory,
  type TrainingLog,
  type Workout,
  type WorkoutExercise,
  type WorkoutSet,
  type WeightUnit,
} from '@gainframe/shared'

import { db, weightSteps, weightUnits } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'

const readStrengthData = async () => {
  const [workouts, sets, slots, custom, units, steps, lighterWeeks] = await Promise.all([
    db.workouts.filter((workout) => workout.deletedAt === null).toArray(),
    db.workoutSets.filter((set) => set.deletedAt === null && set.completedAt !== null).toArray(),
    db.workoutExercises.filter((slot) => slot.deletedAt === null).toArray(),
    db.exercises.toArray(),
    weightUnits.all(),
    weightSteps.all(),
    db.lighterWeeks.toArray(),
  ])
  return {
    workouts,
    sets,
    slots,
    custom,
    muscles: exerciseMuscles(custom),
    units,
    steps,
    lighterWeeks,
  }
}

// Also the log `plateauVerdict` reads.
export interface StrengthData extends TrainingLog {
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
  lighterWeeks: LighterWeek[]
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
  return recentSpan(
    strengthHistory({ exerciseId, workouts: data.workouts, sets: data.sets, measure }),
    today,
  )
}

/** The part of `all`, oldest first, that a strength chart shows on `today`. */
export function recentSpan<T extends StrengthPoint>(
  all: T[],
  today: LocalDate,
): { all: T[]; points: T[]; from: LocalDate } {
  const start = addDays(today, 1 - SPAN_DAYS)
  const recent = all.filter(({ localDate }) => localDate >= start)
  const points = recent.length >= 2 ? recent : all
  return { all, points, from: points[0]?.localDate ?? start }
}
