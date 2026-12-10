'use client'

import {
  dailyWeights,
  funFacts,
  journey,
  type JourneyFoodDay,
  type JourneyLift,
  type LocalDate,
  loadRules,
  milestones,
  nutritionTotals,
  strengthHistory,
  summarizeHistory,
} from '@gainframe/shared'
import { useCallback } from 'react'

import { db, weightUnits } from '@/db/client'
import { currentProfile, currentTargets } from '@/db/profile'
import { useLiveQuery } from '@/db/use-live-query'
import { findLibraryEntry, type LibraryEntry } from '@/features/exercises/library'
import { isBodyweight } from '@/features/workout/exercise-info'
import { deviceTimeZone } from '@/i18n/time-zone'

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
  const finished = workouts.filter(({ endedAt }) => endedAt !== null)
  const exercises = new Map<string, LibraryEntry>()
  const lifts = [...new Set(sets.map(({ exerciseId }) => exerciseId))].flatMap(
    (exerciseId): JourneyLift[] => {
      const entry = findLibraryEntry(exerciseId, custom)
      if (entry === undefined) return []
      exercises.set(exerciseId, entry)
      const measure = isBodyweight(entry.equipment) ? 'reps' : 'e1rm'
      const points = strengthHistory({ exerciseId, workouts: finished, sets, measure })
      return [{ exerciseId, measure, points }]
    },
  )

  const liveMeals = new Set(meals.map(({ id }) => id))
  const itemsByMeal = Map.groupBy(items, ({ mealId }) => mealId)
  const foodDays: JourneyFoodDay[] = [...Map.groupBy(meals, ({ localDate }) => localDate)].map(
    ([localDate, day]) => ({
      localDate,
      meals: day.length,
      ...nutritionTotals(day.flatMap(({ id }) => itemsByMeal.get(id) ?? [])),
    }),
  )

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
