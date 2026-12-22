'use client'

import {
  dailyWeights,
  funFacts,
  journey,
  journeyFoodDays,
  type LocalDate,
  loadRules,
  milestones,
  summarizeHistory,
} from '@gainframe/shared'
import { useCallback } from 'react'

import { db, weightUnits } from '@/db/client'
import { currentProfile, currentTargets } from '@/db/profile'
import { useLiveQuery } from '@/db/use-live-query'
import { findLibraryEntry } from '@/features/exercises/library'
import { deviceTimeZone } from '@/i18n/time-zone'

import { liftsOf } from './journey-data'

async function readJourney(today: LocalDate) {
  const [workouts, slots, sets, custom, metrics, meals, items, foods, units, profile, targets] =
    await Promise.all([
      db.workouts.filter((workout) => workout.deletedAt === null).toArray(),
      db.workoutExercises.filter((slot) => slot.deletedAt === null).toArray(),
      db.workoutSets.filter((set) => set.deletedAt === null && set.completedAt !== null).toArray(),
      db.exercises.toArray(),
      db.bodyMetrics.filter((metric) => metric.deletedAt === null).toArray(),
      db.meals.filter((meal) => meal.deletedAt === null).toArray(),
      db.mealItems.filter((item) => item.deletedAt === null).toArray(),
      db.foods.toArray(),
      weightUnits.all(),
      currentProfile(db),
      currentTargets(db),
    ])

  const entries = summarizeHistory({ workouts, slots, sets, load: loadRules(custom) })
  const { lifts, exercises } = liftsOf({ workouts, sets, custom })
  const liveMeals = new Set(meals.map(({ id }) => id))
  const foodDays = journeyFoodDays(meals, items)

  const path = journey({
    today,
    entries,
    lifts,
    weights: dailyWeights(
      metrics.toSorted((a, b) => Date.parse(a.measuredAt) - Date.parse(b.measuredAt)),
    ),
    foodDays,
    proteinTargetG: targets?.proteinG ?? null,
  })
  if (path === null) return null
  const phase = profile?.phase ?? null
  return {
    journey: path,
    milestones: milestones({ journey: path, entries, phase, today }),
    funFacts: funFacts({
      journey: path,
      entries,
      foodDays,
      foodNames: items.filter(({ mealId }) => liveMeals.has(mealId)).map(({ name }) => name),
      foods,
      isBarbell: (exerciseId) => findLibraryEntry(exerciseId, custom)?.equipment === 'barbell',
      timeZone: profile?.timeZone ?? deviceTimeZone(),
      today,
    }),
    exercises,
    units,
    phase,
  }
}

export type JourneyView = NonNullable<Awaited<ReturnType<typeof readJourney>>>

/**
 * "Since day one" for `today`, kept current: null before the first finished
 * workout, undefined while loading.
 */
export function useJourney(today: LocalDate): JourneyView | null | undefined {
  const read = useCallback(() => readJourney(today), [today])
  return useLiveQuery(read)
}
