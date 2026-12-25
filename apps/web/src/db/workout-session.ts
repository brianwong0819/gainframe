import type { Workout } from '@gainframe/shared'

import type { Repositories } from './repositories'
import type { GainframeDb } from './schema'
import { createActiveWorkout } from './workout-session-active'
import { createPastWrites } from './workout-session-past'
import { createSessionRows, noRest } from './workout-session-rows'
import { createSessionPrefill } from './workout-session-prefill'
import { createStartWrites } from './workout-session-start'
import { createSetWrites } from './workout-session-sets'
import { createSlotWrites } from './workout-session-slots'
import { createSwapWrites } from './workout-session-swap'

// The workout in progress and the writes that log it. Every change goes through
// the repositories, so each completed set is stored, with its outbox entry, the
// moment it is completed; iOS may end a backgrounded home-screen app at any time.
export function createWorkoutSession(
  db: GainframeDb,
  repos: Repositories,
  now: () => Date = () => new Date(),
) {
  const rows = createSessionRows(db, repos)
  const prefill = createSessionPrefill(db, repos, rows)

  const slotWrites = createSlotWrites(db, repos, rows, prefill)

  return {
    findActive: rows.findActive,
    active: createActiveWorkout(db, rows, prefill),
    ...createStartWrites(db, repos, rows, prefill, now),
    ...createSetWrites(db, repos, rows, prefill, now),
    ...slotWrites,
    ...createPastWrites(db, repos, rows, prefill, slotWrites, now),
    ...createSwapWrites(db, repos, rows, prefill),

    async finish(workoutId: string): Promise<Workout> {
      return repos.workouts.update(workoutId, { endedAt: now().toISOString(), ...noRest })
    },
  }
}

export type WorkoutSession = ReturnType<typeof createWorkoutSession>
