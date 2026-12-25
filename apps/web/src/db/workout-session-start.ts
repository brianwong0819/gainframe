import { toLocalDate, type Workout } from '@gainframe/shared'

import type { Repositories } from './repositories'
import type { GainframeDb } from './schema'
import { noRest, type SessionRows } from './workout-session-rows'
import type { SessionPrefill } from './workout-session-prefill'

// The writes that start a workout, empty or from a plan day.
export function createStartWrites(
  db: GainframeDb,
  repos: Repositories,
  rows: SessionRows,
  prefill: SessionPrefill,
  now: () => Date,
) {
  const { findActive } = rows
  const { prefillTables, layOut, createSet } = prefill

  return {
    // Resumes the workout in progress, or starts an empty one.
    async start(timeZone: string): Promise<Workout> {
      return db.transaction('rw', db.workouts, db.outbox, async () => {
        const active = await findActive()
        if (active !== undefined) return active
        const startedAt = now().toISOString()
        return repos.workouts.create({
          startedAt,
          endedAt: null,
          planDayId: null,
          localDate: toLocalDate(startedAt, timeZone),
          note: null,
          ...noRest,
        })
      })
    },

    // Resumes the workout in progress, or starts one from a plan day: its
    // exercises in order, each with its target number of sets (half of them in
    // a lighter week), prefilled.
    async startFromPlanDay(dayId: string, timeZone: string): Promise<Workout> {
      const tables = [...prefillTables, db.planDays, db.planItems]
      return db.transaction('rw', tables, async () => {
        const active = await findActive()
        if (active !== undefined) return active
        const day = await repos.planDays.get(dayId)
        if (day === undefined) throw new Error(`No plan day ${dayId}`)
        const startedAt = now().toISOString()
        const workout = await repos.workouts.create({
          startedAt,
          endedAt: null,
          planDayId: dayId,
          localDate: toLocalDate(startedAt, timeZone),
          note: null,
          ...noRest,
        })
        await layOut(workout, {
          addSlot: (values) => repos.workoutExercises.create(values),
          addSet: (slot) => createSet(slot, workout),
        })
        return workout
      })
    },
  }
}
