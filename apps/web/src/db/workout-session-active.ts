import {
  inLighterWeek,
  type Progression,
  type WarmUpValues,
  withoutWarmUps,
  type Workout,
  type WorkoutExercise,
  type WorkoutSet,
} from '@gainframe/shared'
import { liveQuery, type Subscription } from 'dexie'

import { type Histories, readHistories, turnToday } from './exercise-history'
import type { GainframeDb } from './schema'
import type { LiveSource } from './use-live-query'
import type { SessionPrefill, SessionSettings } from './workout-session-prefill'
import { firstRound, inOrder, live, type SessionRows } from './workout-session-rows'

// One exercise slot of the active workout, as the screen shows it: its live sets
// in order, last time's completed sets of the same exercise (of the same turn
// when the workout has it twice, `setsOfTurn`), the heaviest weight of the
// exercise in earlier workouts (null if none), what earlier workouts suggest for today's sets (`progressionFor`), and the warm-up
// sets to offer (`warmUpOffer`).
export interface SlotState {
  slot: WorkoutExercise
  sets: WorkoutSet[]
  previous: WorkoutSet[]
  bestKg: number | null
  progression: Progression | null
  warmUps: WarmUpValues[]
}

export interface ActiveWorkoutState {
  workout: Workout
  // In a lighter week (M9-10).
  lighter: boolean
  slots: SlotState[]
  // The completed sets of the exercises in earlier workouts, which a set must
  // beat to be a record. The same array until the log changes.
  earlier: WorkoutSet[]
}

// The rows of the workout in progress, deleted ones included, and the settings.
interface Today {
  workout: Workout
  slots: WorkoutExercise[]
  sets: WorkoutSet[]
  settings: SessionSettings
}

// Everything the active workout screen shows, kept current; null when no
// workout is open. It is two live queries. One reads the workout's own rows, at
// every tap. The other reads the earlier workouts of its exercises, once: it runs
// again only when one of them changes or an exercise joins the workout, so a
// tap is as fast with years of log as with none (M1-32, L-127).
export function createActiveWorkout(
  db: GainframeDb,
  { findActive, allSlots, workoutSets }: SessionRows,
  { readSettings, slotProgression, warmUpOffers }: SessionPrefill,
): LiveSource<ActiveWorkoutState | null> {
  async function readToday(): Promise<Today | null> {
    const workout = await findActive()
    if (workout === undefined) return null
    const [slots, sets, settings] = await Promise.all([
      allSlots(workout.id),
      workoutSets(workout.id),
      readSettings(),
    ])
    return { workout, slots, sets, settings }
  }

  function stateOf(today: Today, histories: Histories): ActiveWorkoutState {
    const { workout, slots, sets: allSets, settings } = today
    const ordered = inOrder(slots, allSets)
    const offers = warmUpOffers(ordered, settings)
    return {
      workout,
      lighter: inLighterWeek(settings.lighterWeeks, workout.localDate),
      slots: ordered.map(({ slot, sets }, index) => {
        const history = histories.of(slot.exerciseId, turnToday(slot, slots, allSets))
        const round = firstRound(allSets.filter((set) => set.workoutExerciseId === slot.id))
        return {
          slot,
          sets,
          previous: round === 0 ? history.previous : withoutWarmUps(history.previous).slice(round),
          bestKg: history.bestKg,
          progression: slotProgression(slot, history, workout.localDate, settings),
          warmUps: offers[index] ?? [],
        }
      }),
      earlier: histories.earlier,
    }
  }

  return {
    subscribe({ next, error }) {
      let today: Today | null = null
      // The earlier log: what it was asked for, and its latest read.
      let earlier: { workout: Workout; ids: Set<string>; subscription: Subscription } | null = null
      let histories: Histories | null = null

      function show() {
        if (today !== null && histories !== null) next(stateOf(today, histories))
      }

      // Until the new read arrives the screen keeps its last state.
      function readEarlier(workout: Workout, ids: Set<string>) {
        earlier?.subscription.unsubscribe()
        histories = null
        const subscription = liveQuery(() => readHistories(db, workout, [...ids])).subscribe({
          next: (value) => {
            histories = value
            show()
          },
          error,
        })
        earlier = { workout, ids, subscription }
      }

      const rows = liveQuery(readToday).subscribe({
        next: (value) => {
          today = value
          if (value === null) {
            next(null)
            return
          }
          const { workout, slots } = value
          const ids = new Set(slots.filter(live).map(({ exerciseId }) => exerciseId))
          const covered =
            earlier?.workout.id === workout.id &&
            earlier.workout.startedAt === workout.startedAt &&
            earlier.workout.localDate === workout.localDate &&
            [...ids].every((id) => earlier?.ids.has(id))
          if (covered) show()
          else readEarlier(workout, ids)
        },
        error,
      })
      return {
        unsubscribe() {
          rows.unsubscribe()
          earlier?.subscription.unsubscribe()
        },
      }
    },
  }
}
