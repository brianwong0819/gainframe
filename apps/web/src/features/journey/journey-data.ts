import {
  type Exercise,
  type JourneyFoodDay,
  type JourneyLift,
  type Meal,
  type MealItem,
  nutritionTotals,
  strengthHistory,
  type Workout,
  type WorkoutSet,
} from '@gainframe/shared'

import { findLibraryEntry, type LibraryEntry } from '@/features/exercises/library'
import { isBodyweight } from '@/features/workout/exercise-info'

/**
 * Each logged exercise's strength history over the finished workouts, by its
 * estimated 1RM, or by reps for a bodyweight exercise, with its library entry.
 * "Since day one" and "What it knows about you" read the same lifts.
 */
export function liftsOf(input: {
  workouts: readonly Workout[]
  sets: readonly WorkoutSet[]
  custom: readonly Exercise[]
}): { lifts: JourneyLift[]; exercises: Map<string, LibraryEntry> } {
  const finished = input.workouts.filter(({ endedAt }) => endedAt !== null)
  const exercises = new Map<string, LibraryEntry>()
  const lifts = [...new Set(input.sets.map(({ exerciseId }) => exerciseId))].flatMap(
    (exerciseId): JourneyLift[] => {
      const entry = findLibraryEntry(exerciseId, input.custom)
      if (entry === undefined) return []
      exercises.set(exerciseId, entry)
      const measure = isBodyweight(entry.equipment) ? 'reps' : 'e1rm'
      const points = strengthHistory({
        exerciseId,
        workouts: finished,
        sets: input.sets,
        measure,
      })
      return [{ exerciseId, measure, points }]
    },
  )
  return { lifts, exercises }
}

// The protein and energy of each day with a live meal.
export function foodDaysOf(meals: readonly Meal[], items: readonly MealItem[]): JourneyFoodDay[] {
  const itemsByMeal = Map.groupBy(items, ({ mealId }) => mealId)
  return [...Map.groupBy(meals, ({ localDate }) => localDate)].map(([localDate, day]) => ({
    localDate,
    meals: day.length,
    ...nutritionTotals(day.flatMap(({ id }) => itemsByMeal.get(id) ?? [])),
  }))
}
