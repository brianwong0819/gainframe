import {
  bodyWeightOn,
  inLighterWeek,
  type LoadRules,
  loadRules,
  summarizeWorkout,
  type Workout,
  type WorkoutSummary,
} from '@gainframe/shared'

import { liveBodyMetrics } from './body-metrics'
import type { GainframeDb } from './schema'

const live = (row: { deletedAt: string | null }) => row.deletedAt === null

export interface WorkoutSummaryState {
  workout: Workout
  summary: WorkoutSummary
  // The plan and day the workout followed, deleted ones included so past
  // workouts keep their names; null for a workout started empty.
  planName: string | null
  dayName: string | null
}

// A workout's summary with the summary of the last time the same plan day was
// done before it; `previous` is null for a workout started empty, for a day's
// first time, and for a lighter workout (M9-10) or one cut short, whose fewer
// sets would read as a drop.
export interface WorkoutSummaryDetail extends WorkoutSummaryState {
  previous: WorkoutSummary | null
  lighter: boolean
  // For the cardio energy estimate (`bodyWeightOn`); null with no weigh-in.
  bodyWeightKg: number | null
}

// The latest finished workout of the same plan day that started before
// `workout`, those in a lighter week or cut short aside, summarised
// without records (it is only compared with).
async function previousOfDay(
  db: GainframeDb,
  workout: Workout,
  load: LoadRules,
): Promise<WorkoutSummary | null> {
  if (workout.planDayId === null) return null
  const sameDay = await db.workouts.where('planDayId').equals(workout.planDayId).toArray()
  const lighterWeeks = await db.lighterWeeks.toArray()
  const previous = sameDay
    .filter((other) => live(other) && other.endedAt !== null)
    .filter((other) => other.startedAt < workout.startedAt)
    .filter((other) => !inLighterWeek(lighterWeeks, other.localDate))
    .toSorted((a, b) => b.startedAt.localeCompare(a.startedAt))
  for (const other of previous) {
    const sets = await db.workoutSets.where('workoutId').equals(other.id).toArray()
    const slots = await db.workoutExercises.where('workoutId').equals(other.id).toArray()
    const summary = summarizeWorkout({ workout: other, slots, sets, history: [], load })
    if (summary.cutShort === null) return summary
  }
  return null
}

// A workout's summary for the finish screen and history; null when the
// workout does not exist or was deleted. Every read is a direct Dexie call, so
// a live query observes all of them (L-026).
export async function loadWorkoutSummary(
  db: GainframeDb,
  workoutId: string,
): Promise<WorkoutSummaryDetail | null> {
  const workout = await db.workouts.get(workoutId)
  if (workout === undefined || !live(workout)) return null
  const slots = await db.workoutExercises.where('workoutId').equals(workoutId).toArray()
  const sets = await db.workoutSets.where('workoutId').equals(workoutId).toArray()
  const exerciseIds = [...new Set(slots.filter(live).map(({ exerciseId }) => exerciseId))]
  // The completed sets of the same exercises in other workouts, kept below
  // when those workouts are live and started earlier.
  const others = await db.workoutSets
    .where('exerciseId')
    .anyOf(exerciseIds)
    .filter((set) => live(set) && set.completedAt !== null && set.workoutId !== workoutId)
    .toArray()
  const otherWorkouts = await db.workouts.bulkGet([...new Set(others.map((set) => set.workoutId))])
  const custom = await db.exercises.toArray()
  const earlier = new Set(
    otherWorkouts.flatMap((other) =>
      other !== undefined && live(other) && other.startedAt < workout.startedAt ? [other.id] : [],
    ),
  )
  const load = loadRules(custom)
  const summary = summarizeWorkout({
    workout,
    slots,
    sets,
    history: others.filter((set) => earlier.has(set.workoutId)),
    load,
  })
  const day = workout.planDayId === null ? undefined : await db.planDays.get(workout.planDayId)
  const plan = day === undefined ? undefined : await db.plans.get(day.planId)
  const lighter = inLighterWeek(await db.lighterWeeks.toArray(), workout.localDate)
  return {
    workout,
    summary,
    planName: plan?.name ?? null,
    dayName: day?.name ?? null,
    previous: lighter ? null : await previousOfDay(db, workout, load),
    lighter,
    bodyWeightKg: bodyWeightOn(await liveBodyMetrics(db), workout.localDate),
  }
}
