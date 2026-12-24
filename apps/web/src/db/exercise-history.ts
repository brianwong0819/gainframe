import {
  bestWeightKg,
  type DatedPerformance,
  domainConfig,
  easeBackHistory,
  inLighterWeek,
  type LighterWeek,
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
import { Dexie, type Table } from 'dexie'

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

// What was logged before a workout for some exercises.
export interface Histories {
  // An exercise's history as one of its slots today reads it.
  of: (exerciseId: string, today: TurnToday) => ExerciseHistory
  // The completed sets of all the exercises.
  earlier: WorkoutSet[]
}

// The next string of `key`'s length before (-1) or after (1) it. A live query
// observes both ends of a range, an excluded one too, so a range that must not
// observe `key` ends beside it.
const beside = (key: string, by: -1 | 1) =>
  `${key.slice(0, -1)}${String.fromCharCode(key.charCodeAt(key.length - 1) + by)}`

/**
 * Reads everything logged for `exerciseIds` before `workout`. The workout's own
 * rows are neither read nor observed: a live query of this runs again when an
 * earlier workout or a lighter week changes, not when a set of today does
 * (M1-32). All reads start together (L-026).
 */
export async function readHistories(
  db: GainframeDb,
  workout: Workout,
  exerciseIds: readonly string[],
): Promise<Histories> {
  const otherRows = async <T>(table: Table<T, string>, exerciseId: string): Promise<T[]> => {
    const index = '[exerciseId+workoutId]'
    const parts = await Promise.all([
      table
        .where(index)
        .between([exerciseId, Dexie.minKey], [exerciseId, beside(workout.id, -1)], true, true)
        .toArray(),
      table
        .where(index)
        .between([exerciseId, beside(workout.id, 1)], [exerciseId, Dexie.maxKey], true, true)
        .toArray(),
    ])
    return parts.flat()
  }
  const [workouts, lighterWeeks, logs] = await Promise.all([
    db.workouts.where('startedAt').belowOrEqual(beside(workout.startedAt, -1)).toArray(),
    db.lighterWeeks.toArray(),
    Promise.all(
      exerciseIds.map(async (exerciseId) => {
        const [slots, sets] = await Promise.all([
          otherRows(db.workoutExercises, exerciseId),
          otherRows(db.workoutSets, exerciseId),
        ])
        return [exerciseId, { slots, sets }] as const
      }),
    ),
  ])
  const logOf = new Map(logs)
  // A tap asks for the same histories again.
  const known = new Map<string, ExerciseHistory>()
  const earlierIds = new Set(workouts.map(({ id }) => id))
  return {
    of: (exerciseId, today) => {
      const log = logOf.get(exerciseId)
      if (log === undefined) throw new Error(`The history of ${exerciseId} was not read`)
      const key = `${exerciseId} ${String(today.turn)}/${String(today.turns)}`
      const history =
        known.get(key) ??
        exerciseHistory({ ...log, workouts, lighterWeeks }, exerciseId, workout, today)
      known.set(key, history)
      return history
    },
    earlier: logs
      .flatMap(([, { sets }]) => sets)
      .filter((set) => live(set) && set.completedAt !== null && earlierIds.has(set.workoutId)),
  }
}

/**
 * An exercise's earlier workouts as one of its slots today reads them. A heavy
 * and a light slot each read their own turn's; a turn never trained before starts
 * from the exercise's last workout.
 */
function exerciseHistory(
  log: {
    slots: WorkoutExercise[]
    sets: WorkoutSet[]
    workouts: Workout[]
    lighterWeeks: LighterWeek[]
  },
  exerciseId: string,
  workout: Workout,
  today: TurnToday,
): ExerciseHistory {
  const { slots, sets: all, lighterWeeks } = log
  const sets = all.filter(live)
  const workoutIds = new Set(sets.map((set) => set.workoutId))
  const workouts = log.workouts.filter(({ id }) => workoutIds.has(id))
  const earlierIds = new Set(workouts.map(({ id }) => id))
  const earlier = sets.filter((set) => earlierIds.has(set.workoutId) && set.completedAt !== null)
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
  }
}
