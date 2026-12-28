import {
  leadingWarmUps,
  linkWithNext,
  moveItem,
  sharedValueChanges,
  supersetMembers,
  supersetValue,
  unlinkFromNext,
  type WorkoutExercise,
} from '@gainframe/shared'

import { restResolver } from './exercise-rest'
import type { Repositories } from './repositories'
import type { GainframeDb } from './schema'
import { live, nextPosition, type SessionRows } from './workout-session-rows'
import type { SessionPrefill } from './workout-session-prefill'

// The writes to a workout's exercises: adding one, their order and their supersets.
export function createSlotWrites(
  db: GainframeDb,
  repos: Repositories,
  rows: SessionRows,
  prefill: SessionPrefill,
) {
  const { getWorkout, getSlot, liveSlots, slotSets } = rows
  const { prefillTables, createSet, setsToAdd } = prefill

  // Appends an exercise to the workout with its first set, prefilled.
  async function addExercise(workoutId: string, exerciseId: string): Promise<WorkoutExercise> {
    return db.transaction('rw', prefillTables, async () => {
      const workout = await getWorkout(workoutId)
      const slots = await db.workoutExercises.where('workoutId').equals(workoutId).toArray()
      const slot = await repos.workoutExercises.create({
        workoutId,
        exerciseId,
        position: nextPosition(slots),
        supersetGroup: null,
        note: null,
        repsMin: null,
        repsMax: null,
        restS: null,
        planNote: null,
      })
      await createSet(slot, workout)
      return slot
    })
  }

  return {
    addExercise,

    // Appends an exercise with all its sets to do (`setsToAdd`), so that the rest
    // starts after the first one as on a plan day.
    async addExerciseToDo(workoutId: string, exerciseId: string): Promise<WorkoutExercise> {
      return db.transaction('rw', prefillTables, async () => {
        const slot = await addExercise(workoutId, exerciseId)
        const workout = await getWorkout(workoutId)
        const sets = await setsToAdd(slot, workout)
        for (let n = 1; n < sets; n += 1) await createSet(slot, workout)
        return slot
      })
    },

    // Joins an exercise with the one after it into a superset, or splits the
    // superset between them.
    // A new superset starts with the longest rest of its members, which keep
    // it if they are split again, and a member with fewer sets gets sets added
    // until every member has as many as the one with the most, leading warm-ups
    // aside.
    async linkWithNext(slotId: string, linked: boolean): Promise<void> {
      await db.transaction('rw', prefillTables, async () => {
        const slot = await getSlot(slotId)
        const slots = await liveSlots(slot.workoutId)
        const changes = linked ? linkWithNext(slots, slotId) : unlinkFromNext(slots, slotId)
        for (const { id, supersetGroup } of changes) {
          await repos.workoutExercises.update(id, { supersetGroup })
        }
        const restOf = await restResolver(db.exercises)
        const rests = sharedValueChanges(await liveSlots(slot.workoutId), restOf, (s) => s.restS)
        for (const { id, value } of rests) {
          await repos.workoutExercises.update(id, { restS: value })
        }
        if (!linked) return
        const workout = await getWorkout(slot.workoutId)
        const members = supersetMembers(await liveSlots(workout.id), slotId)
        const counts = new Map<string, number>()
        for (const member of members) {
          const sets = (await slotSets(member.id)).filter(live)
          counts.set(member.id, sets.length - leadingWarmUps(sets))
        }
        const rounds = Math.max(...counts.values())
        for (const member of members) {
          for (let n = counts.get(member.id) ?? rounds; n < rounds; n += 1) {
            await createSet(member, workout)
          }
        }
      })
    },

    // Sets the rest of a slot's superset, taken after each round, on every
    // member; on the slot alone when it stands alone.
    async setSupersetRest(slotId: string, restS: number): Promise<void> {
      await db.transaction('rw', db.workoutExercises, db.outbox, async () => {
        const slot = await getSlot(slotId)
        for (const { id } of supersetMembers(await liveSlots(slot.workoutId), slotId)) {
          await repos.workoutExercises.update(id, { restS })
        }
      })
    },

    // `setSupersetRest` for a change relative to the stored rest, read in the
    // same transaction so quick taps all count (L-073).
    async stepSupersetRest(slotId: string, change: (restS: number) => number): Promise<void> {
      await db.transaction('rw', db.workoutExercises, db.outbox, db.exercises, async () => {
        const slot = await getSlot(slotId)
        const members = supersetMembers(await liveSlots(slot.workoutId), slotId)
        const restS = change(supersetValue(members, await restResolver(db.exercises)))
        for (const { id } of members) {
          await repos.workoutExercises.update(id, { restS })
        }
      })
    },

    // Moves an exercise one step up (-1) or down (1), keeping supersets
    // together (`moveItem`); the set panel then follows the new order.
    async moveSlot(slotId: string, direction: -1 | 1): Promise<void> {
      await db.transaction('rw', db.workoutExercises, db.outbox, async () => {
        const slot = await getSlot(slotId)
        const slots = await liveSlots(slot.workoutId)
        for (const { id, position } of moveItem(slots, slotId, direction)) {
          await repos.workoutExercises.update(id, { position })
        }
      })
    },
  }
}
