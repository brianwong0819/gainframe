import {
  BUILT_IN_EXERCISES,
  type BuiltInExercise,
  type Exercise,
  type PlanItem,
  sharedValueChanges,
  takesSetsOf,
} from '@gainframe/shared'

import { restResolver } from './exercise-rest'
import type { Repositories } from './repositories'
import type { GainframeDb } from './schema'

// Where an exercise appears: in how many workouts and on how many plan days.
export interface ExerciseUsage {
  workouts: number
  planDays: number
}

const live = (row: { deletedAt: string | null }) => row.deletedAt === null

// Taking one of the user's own exercises out of the library (M1-35): deleted,
// or merged into the exercise it is a second copy of.
export function createCustomExerciseStore(db: GainframeDb, repos: Repositories) {
  const liveItems = async (exerciseId: string): Promise<PlanItem[]> =>
    db.planItems.filter((item) => live(item) && item.exerciseId === exerciseId).toArray()

  // Every member of a superset states its rest. One that took the old exercise's
  // default now takes the other one's, so the members are made to agree again.
  async function shareRests(planDayIds: ReadonlySet<string>): Promise<void> {
    const restOf = await restResolver(db.exercises)
    for (const planDayId of planDayIds) {
      const items = await db.planItems.where('planDayId').equals(planDayId).filter(live).toArray()
      for (const { id, value } of sharedValueChanges(items, restOf, ({ restS }) => restS)) {
        await repos.planItems.update(id, { restS: value })
      }
    }
  }

  // The unit and bar weights go along to an exercise the user had never done;
  // one with a history of its own keeps its own.
  async function moveSettings(from: string, to: string): Promise<void> {
    const done = await db.workoutSets
      .where('exerciseId')
      .equals(to)
      .filter((set) => live(set) && set.completedAt !== null)
      .count()
    if (done > 0) return
    const units = await db.exerciseUnits.filter(live).toArray()
    if (!units.some(({ exerciseId }) => exerciseId === to)) {
      for (const { id } of units.filter(({ exerciseId }) => exerciseId === from)) {
        await repos.exerciseUnits.update(id, { exerciseId: to })
      }
    }
    const bars = await db.exerciseBars.filter(live).toArray()
    if (!bars.some(({ exerciseId }) => exerciseId === to)) {
      for (const { id } of bars.filter(({ exerciseId }) => exerciseId === from)) {
        await repos.exerciseBars.update(id, { exerciseId: to })
      }
    }
  }

  return {
    // For a live query: the reads start together (L-026).
    async usage(exerciseId: string): Promise<ExerciseUsage> {
      const [slots, items] = await Promise.all([
        db.workoutExercises.where('exerciseId').equals(exerciseId).toArray(),
        liveItems(exerciseId),
      ])
      return {
        workouts: new Set(slots.filter(live).map(({ workoutId }) => workoutId)).size,
        planDays: new Set(items.map(({ planDayId }) => planDayId)).size,
      }
    },

    // Takes the exercise out of the library and the plans. Workouts keep their
    // sets, and its name, which is read from the deleted row.
    async remove(exerciseId: string): Promise<void> {
      await db.transaction('rw', db.exercises, db.planItems, db.outbox, async () => {
        for (const { id } of await liveItems(exerciseId)) await repos.planItems.remove(id)
        await repos.exercises.remove(exerciseId)
      })
    },

    // Puts everything logged and planned under `fromId`, one of the user's own
    // exercises, under `toId` and deletes `fromId`, in one transaction. The log
    // then reads as if `toId` had been used from the start: the rows keep their
    // IDs and values, and deleted slots and sets go along because `slotTurns`
    // reads them. It cannot be undone, since nothing says afterwards which rows
    // came from where.
    async merge(fromId: string, toId: string): Promise<void> {
      const tables = [
        db.exercises,
        db.workoutExercises,
        db.workoutSets,
        db.planItems,
        db.exerciseUnits,
        db.exerciseBars,
        db.dismissals,
        db.outbox,
      ]
      await db.transaction('rw', tables, async () => {
        const from = await repos.exercises.get(fromId)
        const to: Exercise | BuiltInExercise | undefined =
          BUILT_IN_EXERCISES.find(({ id }) => id === toId) ?? (await repos.exercises.get(toId))
        if (from === undefined || to === undefined || !takesSetsOf(to, from)) {
          throw new Error(`${toId} cannot take the sets of ${fromId}`)
        }
        await moveSettings(fromId, toId)
        const moved = { exerciseId: toId }
        for (const { id } of await db.workoutExercises
          .where('exerciseId')
          .equals(fromId)
          .toArray()) {
          await repos.workoutExercises.updateAny(id, moved)
        }
        for (const { id } of await db.workoutSets.where('exerciseId').equals(fromId).toArray()) {
          await repos.workoutSets.updateAny(id, moved)
        }
        const items = await liveItems(fromId)
        for (const { id } of items) await repos.planItems.update(id, moved)
        await shareRests(new Set(items.map(({ planDayId }) => planDayId)))
        // A stall the user has put away stays away under the other name.
        const dismissed = await db.dismissals
          .filter((row) => live(row) && row.exerciseId === fromId)
          .toArray()
        for (const { id } of dismissed) await repos.dismissals.update(id, moved)
        await repos.exercises.remove(fromId)
      })
    },
  }
}
