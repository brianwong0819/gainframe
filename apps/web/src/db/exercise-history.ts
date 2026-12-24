import {
  bestWeightKg,
  type DatedPerformance,
  domainConfig,
  easeBackHistory,
  inLighterWeek,
  performancesSinceBreak,
  previousPerformance,
  setsOfTurn,
  slotTurns,
  trainedThroughBreak,
  withoutWarmUps,
  type Workout,
  type WorkoutExercise,
  type WorkoutSet,
} from '@gainframe/shared'

import type { GainframeDb } from './schema'

// What a slot's prefill reads. `performances` are the exercise's completed sets
// in its latest workouts before this one, the latest first; only those of the
// slot's turn when the exercise is trained more than once a workout
// (`setsOfTurn`). `regular` are those since its last break that were not in a
// lighter week (or added weight in it), which the progression rule reads.
// `previous` is the first of `regular`, so half the sets are never taken for
// the usual ones; without any it is the latest performance.
export interface ExerciseHistory {
  previous: WorkoutSet[]
  performances: DatedPerformance[]
  // The slot had a break and the exercise had none (`trainedThroughBreak`).
  trainedThrough: boolean
  regular: DatedPerformance[]
  bestKg: number | null
  earlier: WorkoutSet[]
}

// Which time today an exercise is trained, and how many times it is
// (`slotTurns`).
export interface TurnToday {
  turn: number
  turns: number
}

export const ONLY_TURN: TurnToday = { turn: 0, turns: 1 }

const live = (row: { deletedAt: string | null }) => row.deletedAt === null

/** The turn of one of a workout's slots. `slots` and `sets` are the workout's, deleted ones included. */
export function turnToday(
  slot: WorkoutExercise,
  slots: readonly WorkoutExercise[],
  sets: readonly WorkoutSet[],
): TurnToday {
  const same = slots.filter(({ exerciseId }) => exerciseId === slot.exerciseId)
  const turnOf = slotTurns(same, sets)
  return { turn: turnOf.get(slot.id) ?? 0, turns: Math.max(0, ...turnOf.values()) + 1 }
}

/**
 * An exercise's earlier workouts as one of its slots today reads them. A heavy
 * and a light slot each read their own turn's; a turn never trained before starts
 * from the exercise's last workout.
 */
export async function exerciseHistory(
  db: GainframeDb,
  exerciseId: string,
  workout: Workout,
  today: TurnToday,
): Promise<ExerciseHistory> {
  const all = await db.workoutSets.where('exerciseId').equals(exerciseId).toArray()
  const slots = await db.workoutExercises.where('exerciseId').equals(exerciseId).toArray()
  const sets = all.filter(live)
  const workoutIds = [...new Set(sets.map((set) => set.workoutId))]
  const workouts = (await db.workouts.bulkGet(workoutIds))
    .filter((other) => other !== undefined)
    .filter((other) => other.id !== workout.id && other.startedAt < workout.startedAt)
  const earlierIds = new Set(workouts.map((other) => other.id))
  const earlier = sets.filter((set) => earlierIds.has(set.workoutId) && set.completedAt !== null)
  const lighterWeeks = await db.lighterWeeks.toArray()
  const isRegular = ({ localDate }: DatedPerformance) => !inLighterWeek(lighterWeeks, localDate)

  const latestOf = (counted: readonly WorkoutSet[]): DatedPerformance[] => {
    const performances: DatedPerformance[] = []
    let before = workout.startedAt
    const { missedWorkouts, topWorkoutsMax } = domainConfig.progression
    const count = Math.max(missedWorkouts, topWorkoutsMax, easeBackHistory())
    while (performances.filter(isRegular).length < count) {
      const performance = previousPerformance({ exerciseId, before, workouts, sets: counted })
      const from = workouts.find(({ id }) => id === performance[0]?.workoutId)
      if (from === undefined) break
      performances.push({ localDate: from.localDate, sets: performance })
      before = from.startedAt
    }
    return performances
  }
  const whole = latestOf(sets)
  const ofTurn = setsOfTurn({ slots, sets: all, ...today }).filter(live)
  const own = ofTurn.length === sets.length ? whole : latestOf(ofTurn)
  const performances = own.length > 0 ? own : whole

  const trainedIds = new Set(withoutWarmUps(earlier).map(({ workoutId }) => workoutId))
  const trainedDays = workouts
    .filter(({ id }) => trainedIds.has(id))
    .map(({ localDate }) => localDate)
    .toSorted()
    .reverse()
  const trainedThrough = trainedThroughBreak(
    [workout.localDate, ...performances.map(({ localDate }) => localDate)],
    [workout.localDate, ...trainedDays],
  )
  const since = trainedThrough
    ? performances
    : performancesSinceBreak(performances, workout.localDate)
  const regular = since.filter(isRegular)
  // More weight than before in a lighter week is the new weight.
  const [latest] = since
  if (latest !== undefined && latest !== regular[0] && regular[0] !== undefined) {
    const top = ({ sets }: DatedPerformance) => bestWeightKg(withoutWarmUps(sets)) ?? 0
    if (top(latest) > top(regular[0])) regular.unshift(latest)
  }
  return {
    previous: [...((regular[0] ?? performances[0])?.sets ?? [])],
    performances,
    trainedThrough,
    regular,
    bestKg: bestWeightKg(earlier),
    earlier,
  }
}
