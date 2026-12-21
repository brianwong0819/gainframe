'use client'

import {
  BUILT_IN_EXERCISES,
  dailyWeights,
  type FactMeal,
  latestCorrections,
  liftPace,
  type LocalDate,
  loadRules,
  maintenanceEnergy,
  restGaps,
  restHabit,
  startTime,
  summarizeHistory,
  trainingDays,
  usualBreakfast,
  weekendProtein,
  withCorrection,
} from '@gainframe/shared'
import { useCallback } from 'react'

import { db } from '@/db/client'
import { currentProfile } from '@/db/profile'
import { useLiveQuery } from '@/db/use-live-query'
import { foodDaysOf, liftsOf } from '@/features/journey/journey-data'
import { deviceTimeZone } from '@/i18n/time-zone'

const builtInRest = new Map(BUILT_IN_EXERCISES.map(({ id, defaultRestS }) => [id, defaultRestS]))

async function readKnown(today: LocalDate) {
  const [workouts, slots, sets, custom, metrics, meals, items, profile, correctionRows] =
    await Promise.all([
      db.workouts.filter((workout) => workout.deletedAt === null).toArray(),
      db.workoutExercises.filter((slot) => slot.deletedAt === null).toArray(),
      db.workoutSets.filter((set) => set.deletedAt === null && set.completedAt !== null).toArray(),
      db.exercises.toArray(),
      db.bodyMetrics.filter((metric) => metric.deletedAt === null).toArray(),
      db.meals.filter((meal) => meal.deletedAt === null).toArray(),
      db.mealItems.filter((item) => item.deletedAt === null).toArray(),
      currentProfile(db),
      db.factCorrections.toArray(),
    ])
  const corrections = latestCorrections(correctionRows)
  const timeZone = profile?.timeZone ?? deviceTimeZone()
  const entries = summarizeHistory({ workouts, slots, sets, load: loadRules(custom) })
  const { lifts, exercises } = liftsOf({ workouts, sets, custom })
  const foodDays = foodDaysOf(meals, items)
  const customRest = new Map(custom.map(({ id, defaultRestS }) => [id, defaultRestS]))
  const itemsByMeal = Map.groupBy(items, ({ mealId }) => mealId)
  const factMeals: FactMeal[] = meals.map(({ id, localDate, mealType }) => ({
    localDate,
    mealType,
    names: (itemsByMeal.get(id) ?? []).map(({ name }) => name),
  }))
  const weights = dailyWeights(
    metrics.toSorted((a, b) => Date.parse(a.measuredAt) - Date.parse(b.measuredAt)),
  )

  return {
    body: {
      maintenance: withCorrection(
        maintenanceEnergy({ today, foodDays, weights }),
        corrections.maintenanceEnergy,
      ),
    },
    training: {
      days: withCorrection(
        trainingDays({ today, workoutDates: entries.map(({ workout }) => workout.localDate) }),
        corrections.trainingDays,
      ),
      start: withCorrection(startTime({ entries, timeZone }), corrections.startTime),
      rest: restHabit(
        restGaps({
          entries,
          exerciseRestS: (id) => builtInRest.get(id) ?? customRest.get(id) ?? null,
          timeZone,
        }),
      ),
      pace: liftPace({ today, lifts }),
    },
    food: {
      weekendProtein: weekendProtein({ today, foodDays }),
      breakfast: usualBreakfast({ today, meals: factMeals }),
    },
    exercises,
  }
}

export type KnownView = Awaited<ReturnType<typeof readKnown>>

/** "What it knows about you" for `today`, kept current; undefined while loading. */
export function useKnown(today: LocalDate): KnownView | undefined {
  const read = useCallback(() => readKnown(today), [today])
  return useLiveQuery(read)
}
