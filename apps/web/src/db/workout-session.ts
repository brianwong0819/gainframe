import {
  type Progression,
  type WarmUpValues,
  withoutWarmUps,
  type Workout,
  type WorkoutExercise,
  type WorkoutSet,
} from '@gainframe/shared'

import { type ExerciseHistory, exerciseHistory, turnToday } from './exercise-history'
import type { Repositories } from './repositories'
import type { GainframeDb } from './schema'
import { createSessionRows, firstRound, noRest } from './workout-session-rows'
import { createSessionPrefill } from './workout-session-prefill'
import { createStartWrites } from './workout-session-start'
import { createSetWrites } from './workout-session-sets'
import { createSlotWrites } from './workout-session-slots'
import { createSwapWrites } from './workout-session-swap'

// One exercise slot of the active workout, as the screen shows it: its live sets
// in order, last time's completed sets of the same exercise (of the same turn
// when the workout has it twice, `setsOfTurn`), the heaviest weight of the
// exercise in earlier workouts (null if none), the completed
// sets of earlier workouts, which a set must beat to be a record, what
// earlier workouts suggest for today's sets (`progressionFor`), and the warm-up
// sets to offer (`warmUpOffer`).
export interface SlotState {
  slot: WorkoutExercise
  sets: WorkoutSet[]
  previous: WorkoutSet[]
  bestKg: number | null
  earlier: WorkoutSet[]
  progression: Progression | null
  warmUps: WarmUpValues[]
}

export interface ActiveWorkoutState {
  workout: Workout
  // In a lighter week (M9-10).
  lighter: boolean
  slots: SlotState[]
}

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
  const { findActive, allSlots, orderedSlots, workoutSets } = rows
  const { isLighter, slotProgression, warmUpOffers } = prefill

  return {
    findActive,
    ...createStartWrites(db, repos, rows, prefill, now),
    ...createSetWrites(db, repos, rows, prefill, now),
    ...createSlotWrites(db, repos, rows, prefill),
    ...createSwapWrites(db, repos, rows, prefill),

    // Everything the active workout screen shows; null when no workout is open.
    async loadActive(): Promise<ActiveWorkoutState | null> {
      const workout = await findActive()
      if (workout === undefined) return null
      const slots = await orderedSlots(workout.id)
      const allSets = await workoutSets(workout.id)
      const everySlot = await allSlots(workout.id)
      const offers = await warmUpOffers(slots)
      const histories = new Map<string, ExerciseHistory>()
      const states: SlotState[] = []
      for (const [index, { slot, sets }] of slots.entries()) {
        const today = turnToday(slot, everySlot, allSets)
        const key = `${slot.exerciseId} ${String(today.turn)}`
        const history =
          histories.get(key) ?? (await exerciseHistory(db, slot.exerciseId, workout, today))
        histories.set(key, history)
        const round = firstRound(allSets.filter((set) => set.workoutExerciseId === slot.id))
        states.push({
          slot,
          sets,
          previous: round === 0 ? history.previous : withoutWarmUps(history.previous).slice(round),
          bestKg: history.bestKg,
          earlier: history.earlier,
          progression: await slotProgression(slot, history, workout.localDate),
          warmUps: offers[index] ?? [],
        })
      }
      return { workout, lighter: await isLighter(workout.localDate), slots: states }
    },

    async finish(workoutId: string): Promise<Workout> {
      return repos.workouts.update(workoutId, { endedAt: now().toISOString(), ...noRest })
    },
  }
}

export type WorkoutSession = ReturnType<typeof createWorkoutSession>
