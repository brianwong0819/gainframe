import {
  instantAt,
  type LocalDate,
  loggedLaterAt,
  setsTakingWeight,
  takesSetsOf,
  type Workout,
  type WorkoutExercise,
  type WorkoutSet,
  withoutWarmUps,
} from '@gainframe/shared'

import { readHistories } from './exercise-history'
import type { Repositories } from './repositories'
import type { GainframeDb } from './schema'
import { newId } from './id'
import { live, noRest, type SessionRows } from './workout-session-rows'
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

// A forgotten workout as it would be logged: the rows are not stored. An
// exercise with an earlier workout has its sets done, as they were then; one
// never done before has sets still to do, since nothing says what they were.
export interface PastDraft {
  workout: Workout
  slots: WorkoutExercise[]
  sets: WorkoutSet[]
}

// The hour a workout without a clock is stored at: any hour of its day would do.
const NOON = 12

// The writes that correct a finished workout: what was forgotten is added
// (M1-34), and sets logged under the wrong exercise change it (M1-35).
export function createPastWrites(
  db: GainframeDb,
  repos: Repositories,
  rows: SessionRows,
  { prefillTables, exerciseFacts, layOut, nextSet, createSet }: SessionPrefill,
  { addExercise }: Pick<ReturnType<typeof createSlotWrites>, 'addExercise'>,
  now: () => Date,
) {
  const { getWorkout, getSlot, getSet, liveSlots, slotSets, workoutSets, writeTables } = rows

  // The slot's first set not done, warm-ups aside.
  const openSet = async (slotId: string): Promise<WorkoutSet | undefined> =>
    (await slotSets(slotId)).find(
      (set) => live(set) && set.completedAt === null && set.kind !== 'warmup',
    )

  // Whether an earlier workout has a working set of the exercise.
  async function trainedBefore(exerciseId: string, workout: Workout): Promise<boolean> {
    const histories = await readHistories(db, workout, [exerciseId])
    return withoutWarmUps(histories.earlier).length > 0
  }

  async function offer(slot: WorkoutExercise, workout: Workout): Promise<OfferedSet> {
    const open = await openSet(slot.id)
    if (open !== undefined) return { setId: open.id, madeSetId: null, madeSlotId: null }
    const { id } = await createSet(slot, workout)
    return { setId: id, madeSetId: id, madeSlotId: null }
  }

  return {
    // What a workout of `date` that followed a plan day (or none) most likely
    // was, for the user to confirm. It starts and ends at the same instant, so
    // it has no length and no start time (`hasClock`); the instant is noon of
    // its day, or now when today's noon is still to come.
    async draftPast(
      date: LocalDate,
      planDayId: string | null,
      timeZone: string,
    ): Promise<PastDraft> {
      const at = now()
      const row = () => ({
        id: newId(at.getTime()),
        userId: null,
        createdAt: at.toISOString(),
        updatedAt: at.toISOString(),
        deletedAt: null,
      })
      const noon = Date.parse(instantAt(date, NOON, timeZone))
      const instant = new Date(Math.min(noon, at.getTime())).toISOString()
      const workout: Workout = {
        ...row(),
        startedAt: instant,
        endedAt: instant,
        planDayId,
        localDate: date,
        note: null,
        ...noRest,
      }
      const slots: WorkoutExercise[] = []
      const sets: WorkoutSet[] = []
      if (planDayId === null) return { workout, slots, sets }
      await layOut(workout, {
        addSlot: (values) => {
          const slot = { ...row(), ...values }
          slots.push(slot)
          return Promise.resolve(slot)
        },
        addSet: async (slot) => {
          sets.push({ ...row(), ...(await nextSet(slot, workout, { slots, sets })) })
        },
      })
      const known = new Set<string>()
      for (const exerciseId of new Set(slots.map((slot) => slot.exerciseId))) {
        if (await trainedBefore(exerciseId, workout)) known.add(exerciseId)
      }
      return {
        workout,
        slots,
        sets: sets.map((set) =>
          known.has(set.exerciseId) ? { ...set, completedAt: instant } : set,
        ),
      }
    },

    // Stores a draft the user confirmed, as it was shown.
    async logPast({ workout, slots, sets }: PastDraft): Promise<Workout> {
      return db.transaction('rw', writeTables, async () => {
        const stored = await repos.workouts.create(workout)
        for (const slot of slots) {
          const { id } = await repos.workoutExercises.create({ ...slot, workoutId: stored.id })
          for (const set of sets.filter((other) => other.workoutExerciseId === slot.id)) {
            await repos.workoutSets.create({
              ...set,
              workoutId: stored.id,
              workoutExerciseId: id,
            })
          }
        }
        return stored
      })
    },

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

    // Puts a slot and its sets under another exercise, with their values, times
    // and IDs as they are. Deleted sets go along, because the first round of a
    // slot is read from them too (`slotTurns`). When the workout already has the
    // other exercise, it holds two slots of it, as a heavy and a light one.
    async changeExercise(slotId: string, exerciseId: string): Promise<void> {
      await db.transaction('rw', [...writeTables, db.exercises], async () => {
        const slot = await getSlot(slotId)
        const from = { id: slot.exerciseId, ...(await exerciseFacts(slot.exerciseId)) }
        const to = { id: exerciseId, ...(await exerciseFacts(exerciseId)) }
        if (!takesSetsOf(to, from)) throw new Error(`${to.id} cannot take the sets of ${from.id}`)
        await repos.workoutExercises.update(slotId, { exerciseId })
        for (const { id } of await slotSets(slotId)) {
          await repos.workoutSets.updateAny(id, { exerciseId })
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
