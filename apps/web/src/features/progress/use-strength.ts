'use client'

import {
  addDays,
  type CustomWeightSteps,
  domainConfig,
  type Exercise,
  hasAddedLoad,
  latestSlots,
  type LocalDate,
  muscleVolume,
  type Plateau,
  type PlateauAdvice,
  plateauAdvice,
  plateauOf,
  plateauSpan,
  type StrengthMeasure,
  type StrengthPoint,
  strengthHistory,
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

export interface PlateauVerdict {
  plateau: Plateau
  advice: PlateauAdvice
  unit: WeightUnit
  bodyweight: boolean
}

/**
 * The plateau and its suggestion for an exercise whose strength history is
 * `points`: by estimated 1RM, or by most reps for a bodyweight exercise; null
 * when it is not flat. The suggestion reads the sets per muscle group over
 * the plateau's span ("Plateau verdict" in docs/design-system.md). A
 * bodyweight exercise that carried added load since its best is not judged.
 */
export function plateauVerdict(input: {
  data: StrengthData
  entry: LibraryEntry
  points: readonly StrengthPoint[]
  today: LocalDate
}): PlateauVerdict | null {
  const { data, entry } = input
  const bodyweight = isBodyweight(entry.equipment)
  const plateau = plateauOf(input.points, input.today)
  if (plateau === null) return null
  if (
    bodyweight &&
    hasAddedLoad({
      exerciseId: entry.id,
      workouts: data.workouts,
      sets: data.sets,
      from: plateau.best.localDate,
    })
  ) {
    return null
  }
  const unit = data.units.get(entry.id) ?? 'kg'
  const slots = latestSlots({
    exerciseId: entry.id,
    workouts: data.workouts,
    slots: data.slots,
    sets: data.sets,
    count: domainConfig.plateau.stuckWorkouts,
  })
  const muscles = muscleMap(data.custom)
  const span = plateauSpan(plateau, input.today)
  const volume = muscleVolume({ workouts: data.workouts, sets: data.sets, muscles, ...span })
  const advice = plateauAdvice({
    muscle: entry.muscle === 'full_body' ? null : entry.muscle,
    volume,
    days: plateau.days,
    bodyweight,
    slots,
    step: weightStepFor(entry.equipment, unit, data.steps),
    unit,
  })
  return { plateau, advice, unit, bodyweight }
}
