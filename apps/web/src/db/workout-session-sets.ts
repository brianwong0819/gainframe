import {
  adjustRestEnd,
  fromKg,
  restSlotAfter,
  setsFollowingWeight,
  setsTakingWeight,
  supersetMembers,
  stepToGrid,
  toKg,
  warmUpRestS,
  type WeightUnit,
  type Workout,
  type WorkoutExercise,
  type WorkoutSet,
} from '@gainframe/shared'

import { restResolver } from './exercise-rest'
import type { Repositories } from './repositories'
import type { GainframeDb } from './schema'
import { firstRound, inOrder, live, noRest, type SessionRows } from './workout-session-rows'
import { noTimedValues, type SessionPrefill } from './workout-session-prefill'

// The writes to a workout's sets, and to the rest that completing one starts.
export function createSetWrites(
  db: GainframeDb,
  repos: Repositories,
  rows: SessionRows,
  prefill: SessionPrefill,
  now: () => Date,
) {
  const { writeTables, getWorkout, getSlot, getSet, liveSlots, allSlots, slotSets, workoutSets } =
    rows
  const { prefillTables, readSettings, exerciseFacts, warmUpOffers, createSet } = prefill

  // Writes a set's weight; a done set's later sets still at its old weight
  // follow it (`setsFollowingWeight`). Runs inside the caller's transaction.
  async function writeWeight(set: WorkoutSet, weightKg: number): Promise<WorkoutSet> {
    const followers = setsFollowingWeight(set, (await slotSets(set.workoutExerciseId)).filter(live))
    for (const { id } of followers) await repos.workoutSets.update(id, { weightKg })
    return repos.workoutSets.update(set.id, { weightKg })
  }

  // The rest after a set of `slot`, in seconds (0 for none). A cardio
  // machine needs no rest timer (M1-14): the next set, if any, starts when
  // the user is ready.
  async function restAfter(slot: WorkoutExercise): Promise<number> {
    if ((await exerciseFacts(slot.exerciseId)).logType === 'cardio') return 0
    return (await restResolver(db.exercises))(slot)
  }

  async function clearRest(workout: Workout): Promise<Workout> {
    if (workout.restStartedAt === null) return workout
    return repos.workouts.update(workout.id, noRest)
  }

  return {
    // Appends a set to an exercise slot, prefilled. In a superset it appends a
    // round, a set to every member, so the members keep the same number of
    // sets; returns the first member's new set, where the round starts.
    async addSet(slotId: string): Promise<WorkoutSet> {
      return db.transaction('rw', prefillTables, async () => {
        const slot = await getSlot(slotId)
        const workout = await getWorkout(slot.workoutId)
        const added: WorkoutSet[] = []
        for (const member of supersetMembers(await liveSlots(workout.id), slotId)) {
          added.push(await createSet(member, workout))
        }
        const [first] = added
        if (first === undefined) throw new Error(`No live exercise slot ${slotId}`)
        return first
      })
    },

    // Puts the offered warm-up sets before a slot's first set (M9-09); does
    // nothing when there is no offer any more, so a double tap adds them once.
    // Returns the first one added.
    async addWarmUps(slotId: string): Promise<WorkoutSet | null> {
      return db.transaction('rw', prefillTables, async () => {
        const slot = await getSlot(slotId)
        const slots = inOrder(await allSlots(slot.workoutId), await workoutSets(slot.workoutId))
        const index = slots.findIndex((other) => other.slot.id === slotId)
        const offer = warmUpOffers(slots, await readSettings())[index] ?? []
        const start = firstRound(await slotSets(slotId))
        for (const { id, position } of offer.length === 0 ? [] : (slots[index]?.sets ?? [])) {
          await repos.workoutSets.update(id, { position: position + offer.length })
        }
        const added: WorkoutSet[] = []
        for (const [n, values] of offer.entries()) {
          const set = await repos.workoutSets.create({
            workoutExerciseId: slotId,
            workoutId: slot.workoutId,
            exerciseId: slot.exerciseId,
            position: start + n,
            kind: 'warmup',
            ...values,
            rpe: null,
            completedAt: null,
            ...noTimedValues,
          })
          added.push(set)
        }
        return added[0] ?? null
      })
    },

    // Takes a slot's warm-up sets not done yet out again.
    async removeWarmUps(slotId: string): Promise<void> {
      await db.transaction('rw', db.workoutSets, db.outbox, async () => {
        for (const { id, kind, completedAt } of (await slotSets(slotId)).filter(live)) {
          if (kind === 'warmup' && completedAt === null) await repos.workoutSets.remove(id)
        }
      })
    },

    // Moves a set's weight or reps by `delta`, never below 0, reading the stored
    // value in the same transaction so quick taps all count.
    async stepReps(setId: string, delta: number): Promise<WorkoutSet> {
      return db.transaction('rw', db.workoutSets, db.outbox, async () => {
        const set = await getSet(setId)
        return repos.workoutSets.update(setId, { reps: Math.max(0, set.reps + delta) })
      })
    },

    // Steps the weight as shown in `unit` to the next multiple of `step`, so
    // taps land on whole steps (45, 50, 55 lb; 5, 7.5, 10 kg) even from a weight
    // converted from the other unit. A done set's later sets follow it, as with
    // `setWeight`.
    async stepWeight(
      setId: string,
      step: number,
      direction: -1 | 1,
      unit: WeightUnit,
    ): Promise<WorkoutSet> {
      return db.transaction('rw', db.workoutSets, db.outbox, async () => {
        const set = await getSet(setId)
        return writeWeight(set, toKg(stepToGrid(fromKg(set.weightKg, unit), step, direction), unit))
      })
    },

    // Changes a timed or cardio set's time, distance, level or machine figures
    // from its stored values (`stepClock`, `stepDistance`, `stepLevel`,
    // `stepCardioExtra`), read in the same
    // transaction so quick taps all count.
    async adjustSet(
      setId: string,
      change: (
        set: WorkoutSet,
      ) => Partial<
        Pick<
          WorkoutSet,
          | 'durationS'
          | 'distanceM'
          | 'level'
          | 'avgHeartRateBpm'
          | 'inclinePct'
          | 'floors'
          | 'energyKcal'
        >
      >,
    ): Promise<WorkoutSet> {
      return db.transaction('rw', db.workoutSets, db.outbox, async () =>
        repos.workoutSets.update(setId, change(await getSet(setId))),
      )
    },

    // Stores a typed weight. When the set is done, its later sets not done yet
    // that are still at its old weight take the new one, so correcting a set
    // ticked at the wrong weight also fixes the sets prefilled from it.
    async setWeight(setId: string, weightKg: number): Promise<WorkoutSet> {
      return db.transaction('rw', db.workoutSets, db.outbox, async () =>
        writeWeight(await getSet(setId), weightKg),
      )
    },

    // Completes a set and, in the same transaction, starts the rest after it:
    // the slot's rest, else the exercise's default. In a superset the rest
    // waits for the end of the round and takes the last member's rest. After a
    // warm-up it is short (`warmUpRestS`). No rest follows the last set still
    // to do, or an exercise whose rest is 0.
    async completeSet(setId: string): Promise<Workout> {
      return db.transaction('rw', [...writeTables, db.exercises], async () => {
        const at = now()
        const set = await repos.workoutSets.update(setId, { completedAt: at.toISOString() })
        const workout = await getWorkout(set.workoutId)
        const slots = await liveSlots(workout.id)
        const ids = new Set(slots.map(({ id }) => id))
        const sets = (await db.workoutSets.where('workoutId').equals(workout.id).toArray()).filter(
          (other) => live(other) && ids.has(other.workoutExerciseId),
        )
        // A plan day's later sets of a new exercise take this set's weight.
        const sameSlot = sets.filter((other) => other.workoutExerciseId === set.workoutExerciseId)
        for (const { id } of setsTakingWeight(set, sameSlot)) {
          await repos.workoutSets.update(id, { weightKg: set.weightKg })
        }
        const toDo = sets.some((other) => other.completedAt === null)
        const restSlotId = toDo
          ? restSlotAfter(slots, sets, set.workoutExerciseId, set.position)
          : null
        const restSlot = slots.find(({ id }) => id === restSlotId)
        const fullS = restSlot === undefined ? 0 : await restAfter(restSlot)
        const restS = set.kind === 'warmup' ? warmUpRestS(fullS) : fullS
        if (restS === 0) return clearRest(workout)
        return repos.workouts.update(workout.id, {
          restStartedAt: at.toISOString(),
          restEndsAt: new Date(at.getTime() + restS * 1000).toISOString(),
        })
      })
    },

    // Marks a completed set as not done; the rest it started no longer applies.
    async uncompleteSet(setId: string): Promise<Workout> {
      return db.transaction('rw', writeTables, async () => {
        const set = await repos.workoutSets.update(setId, { completedAt: null })
        return clearRest(await getWorkout(set.workoutId))
      })
    },

    // Moves the running rest's end by `deltaS` seconds, never before now.
    async adjustRest(workoutId: string, deltaS: number): Promise<Workout> {
      return db.transaction('rw', db.workouts, db.outbox, async () => {
        const workout = await getWorkout(workoutId)
        if (workout.restEndsAt === null) return workout
        return repos.workouts.update(workoutId, {
          restEndsAt: adjustRestEnd(workout.restEndsAt, deltaS, now().getTime()),
        })
      })
    },

    // Ends the rest: skipped, or its cue dismissed.
    async endRest(workoutId: string): Promise<Workout> {
      return db.transaction('rw', db.workouts, db.outbox, async () =>
        clearRest(await getWorkout(workoutId)),
      )
    },
  }
}
