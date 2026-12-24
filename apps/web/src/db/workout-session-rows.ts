import type { Workout, WorkoutExercise, WorkoutSet } from '@gainframe/shared'

import type { Repositories } from './repositories'
import type { GainframeDb } from './schema'

export const live = (row: { deletedAt: string | null }) => row.deletedAt === null

export const noRest = { restStartedAt: null, restEndsAt: null } as const

// The round a slot starts at, from 0: a superset's later rounds keep their
// rounds as positions when a swap moves them to a slot of their own, so they
// are still set beside last time's sets of the same rounds. `sets` are all the
// slot's sets, deleted ones included.
export function firstRound(sets: readonly WorkoutSet[]): number {
  return sets.length === 0 ? 0 : Math.min(...sets.map(({ position }) => position))
}

export function nextPosition(rows: readonly { position: number }[]): number {
  return rows.reduce((max, row) => Math.max(max, row.position + 1), 0)
}

// The reads that the writes of a workout share: its rows, live or all of them.
export function createSessionRows(db: GainframeDb, repos: Repositories) {
  // The tables a write to the workout itself may change.
  const writeTables = [db.workouts, db.workoutExercises, db.workoutSets, db.outbox]

  // The latest workout that has not ended. Only one is started at a time; if a
  // second ever appears (two devices after sync), the latest one is resumed.
  async function findActive(): Promise<Workout | undefined> {
    return db.workouts
      .orderBy('startedAt')
      .reverse()
      .filter((workout) => live(workout) && workout.endedAt === null)
      .first()
  }

  async function getWorkout(id: string): Promise<Workout> {
    const workout = await repos.workouts.get(id)
    if (workout === undefined) throw new Error(`No workout ${id}`)
    return workout
  }

  async function getSlot(id: string): Promise<WorkoutExercise> {
    const slot = await repos.workoutExercises.get(id)
    if (slot === undefined) throw new Error(`No exercise slot ${id}`)
    return slot
  }

  async function getSet(id: string): Promise<WorkoutSet> {
    const set = await repos.workoutSets.get(id)
    if (set === undefined) throw new Error(`No set ${id}`)
    return set
  }

  async function liveSlots(workoutId: string): Promise<WorkoutExercise[]> {
    return db.workoutExercises.where('workoutId').equals(workoutId).filter(live).toArray()
  }

  // All slots and sets of the workout, deleted ones included.
  async function allSlots(workoutId: string): Promise<WorkoutExercise[]> {
    return db.workoutExercises.where('workoutId').equals(workoutId).toArray()
  }

  async function workoutSets(workoutId: string): Promise<WorkoutSet[]> {
    return db.workoutSets.where('workoutId').equals(workoutId).toArray()
  }

  // The workout's live slots in order, each with its live sets in order.
  async function orderedSlots(
    workoutId: string,
  ): Promise<{ slot: WorkoutExercise; sets: WorkoutSet[] }[]> {
    const slots = (await liveSlots(workoutId)).toSorted((a, b) => a.position - b.position)
    const sets = await db.workoutSets.where('workoutId').equals(workoutId).filter(live).toArray()
    return slots.map((slot) => ({
      slot,
      sets: sets
        .filter((set) => set.workoutExerciseId === slot.id)
        .toSorted((a, b) => a.position - b.position),
    }))
  }

  async function slotSets(slotId: string): Promise<WorkoutSet[]> {
    const sets = await db.workoutSets.where('workoutExerciseId').equals(slotId).toArray()
    return sets.toSorted((a, b) => a.position - b.position)
  }

  return {
    writeTables,
    findActive,
    getWorkout,
    getSlot,
    getSet,
    liveSlots,
    allSlots,
    orderedSlots,
    slotSets,
    workoutSets,
  }
}

export type SessionRows = ReturnType<typeof createSessionRows>
