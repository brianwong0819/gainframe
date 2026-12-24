import {
  addDays,
  currentLighterWeek,
  type LocalDate,
  newLighterWeek,
  toLocalDate,
} from '@gainframe/shared'

import type { Repositories } from './repositories'
import type { GainframeDb } from './schema'

// The lighter weeks the user started (M9-10), as synced rows so they hold on
// every device (L-051).
export function createLighterWeekStore(
  db: GainframeDb,
  repositories: Repositories,
  now: () => Date = () => new Date(),
) {
  const tables = [db.lighterWeeks, db.workouts, db.outbox]
  const liveWeeks = () => db.lighterWeeks.filter((row) => row.deletedAt === null).toArray()
  const workoutBetween = async (from: LocalDate, to: LocalDate) =>
    (await db.workouts
      .filter((row) => row.deletedAt === null && row.localDate >= from && row.localDate <= to)
      .first()) !== undefined
  // Its one read runs before any await, so a live query observes it (L-026).
  const daysFrom = async (today: LocalDate) =>
    newLighterWeek(today, await workoutBetween(today, today))

  return {
    // The days a lighter week started now would cover.
    next: (timeZone: string) => daysFrom(toLocalDate(now().toISOString(), timeZone)),

    // Starts a lighter week; does nothing when one is in progress or about to
    // start, so a double tap starts one.
    async start(timeZone: string): Promise<void> {
      const today = toLocalDate(now().toISOString(), timeZone)
      await db.transaction('rw', tables, async () => {
        if (currentLighterWeek(await liveWeeks(), today) !== null) return
        await repositories.lighterWeeks.create(await daysFrom(today))
      })
    },

    // Ends every lighter week not over yet, also one another device started.
    // One without a workout is taken back whole; otherwise its lighter
    // workouts stay marked as such, today's included.
    async stop(timeZone: string): Promise<void> {
      const today = toLocalDate(now().toISOString(), timeZone)
      await db.transaction('rw', tables, async () => {
        for (const { id, startsOn, endsOn } of await liveWeeks()) {
          if (endsOn < today) continue
          if (!(await workoutBetween(startsOn, today))) {
            await repositories.lighterWeeks.remove(id)
            continue
          }
          const last = (await workoutBetween(today, today)) ? today : addDays(today, -1)
          await repositories.lighterWeeks.update(id, { endsOn: last })
        }
      })
    },
  }
}
