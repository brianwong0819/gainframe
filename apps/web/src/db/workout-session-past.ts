import {
  loggedLaterAt,
  setsTakingWeight,
  type Workout,
  type WorkoutExercise,
  type WorkoutSet,
} from '@gainframe/shared'

import type { Repositories } from './repositories'
import type { GainframeDb } from './schema'
import { live, type SessionRows } from './workout-session-rows'
import type { SessionPrefill } from './workout-session-prefill'
import type { createSlotWrites } from './workout-session-slots'

// A set offered for a finished workout: it is stored, so its values can be
// edited, but counts only once `logSet` completes it.
export interface OfferedSet {
  setId: string
  // Rows made for the offer, which `withdrawSet` takes out again; null for a
  // planned set or exercise the workout already had.
  madeSetId: string | null
  madeSlotId: string | null
}

// The writes that add what was forgotten to a finished workout (M1-34).
export function createPastWrites(
  db: GainframeDb,
  repos: Repositories,
  rows: SessionRows,
  { prefillTables, createSet }: SessionPrefill,
  { addExercise }: Pick<ReturnType<typeof createSlotWrites>, 'addExercise'>,
) {
  const { getWorkout, getSlot, getSet, liveSlots, slotSets, workoutSets } = rows

  // The slot's first set not done, warm-ups aside.
  const openSet = async (slotId: string): Promise<WorkoutSet | undefined> =>
    (await slotSets(slotId)).find(
      (set) => live(set) && set.completedAt === null && set.kind !== 'warmup',
    )

  async function offer(slot: WorkoutExercise, workout: Workout): Promise<OfferedSet> {
    const open = await openSet(slot.id)
    if (open !== undefined) return { setId: open.id, madeSetId: null, madeSlotId: null }
    const { id } = await createSet(slot, workout)
    return { setId: id, madeSetId: id, madeSlotId: null }
  }

  return {
    // Offers the next set of an exercise: one the plan laid out and the user
    // did not tick, else a new one, prefilled.
    async offerSet(slotId: string): Promise<OfferedSet> {
      return db.transaction('rw', prefillTables, async () => {
        const slot = await getSlot(slotId)
        return offer(slot, await getWorkout(slot.workoutId))
      })
    },

    // Offers the first set of an exercise: in the slot that was skipped when the
    // workout has one, else in a new slot at the end.
    async offerExercise(workoutId: string, exerciseId: string): Promise<OfferedSet> {
      return db.transaction('rw', prefillTables, async () => {
        const slots = (await liveSlots(workoutId)).toSorted((a, b) => a.position - b.position)
        for (const slot of slots.filter((other) => other.exerciseId === exerciseId)) {
          const sets = (await slotSets(slot.id)).filter(live)
          const done = sets.some(({ completedAt }) => completedAt !== null)
          if (!done) return offer(slot, await getWorkout(workoutId))
        }
        const added = await addExercise(workoutId, exerciseId)
        const [first] = await slotSets(added.id)
        if (first === undefined) throw new Error(`No first set in slot ${added.id}`)
        return { setId: first.id, madeSetId: first.id, madeSlotId: added.id }
      })
    },

    // Counts an offered set as done. As in the workout, later sets of a new
    // exercise that still have no weight take this one's.
    async logSet(setId: string): Promise<void> {
      await db.transaction('rw', db.workouts, db.workoutSets, db.outbox, async () => {
        const set = await getSet(setId)
        const workout = await getWorkout(set.workoutId)
        const completedAt = loggedLaterAt(workout, await workoutSets(workout.id), set)
        await repos.workoutSets.update(setId, { completedAt })
        const sameSlot = (await slotSets(set.workoutExerciseId)).filter(live)
        for (const { id } of setsTakingWeight(set, sameSlot)) {
          await repos.workoutSets.update(id, { weightKg: set.weightKg })
        }
      })
    },

    // Takes out the rows made for an offer the user did not log.
    async withdrawSet({ setId, madeSetId, madeSlotId }: OfferedSet): Promise<void> {
      await db.transaction('rw', db.workoutExercises, db.workoutSets, db.outbox, async () => {
        const set = await repos.workoutSets.get(setId)
        if (set?.completedAt !== null) return
        if (madeSlotId !== null) await repos.workoutExercises.remove(madeSlotId)
        else if (madeSetId !== null) await repos.workoutSets.remove(madeSetId)
      })
    },
  }
}
