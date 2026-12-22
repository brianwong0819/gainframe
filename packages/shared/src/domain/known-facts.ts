import { BUILT_IN_EXERCISES } from '../built-in-exercises.ts'
import type { Exercise } from '../schemas/exercise.ts'
import type { FactCorrection } from '../schemas/fact-correction.ts'
import type { Meal, MealItem } from '../schemas/food.ts'
import type { LocalDate } from '../schemas/row.ts'
import type { Workout, WorkoutExercise, WorkoutSet } from '../schemas/workout.ts'
import type { DailyWeight } from './body-weight.ts'
import { type Corrections, latestCorrections, withCorrection } from './fact-corrections.ts'
import { journeyFoodDays, journeyLifts } from './journey.ts'
import { liftPace, restGaps, restHabit, startTime, trainingDays } from './learned-facts.ts'
import {
  type FactMeal,
  maintenanceEnergy,
  usualBreakfast,
  weekendProtein,
} from './learned-facts-food.ts'
import { loadRules } from './workout.ts'
import { summarizeHistory } from './workout-summary.ts'

const builtInRest = new Map(BUILT_IN_EXERCISES.map(({ id, defaultRestS }) => [id, defaultRestS]))

const maintenanceFact = (
  input: Parameters<typeof maintenanceEnergy>[0],
  corrections: Corrections,
) => withCorrection(maintenanceEnergy(input), corrections.maintenanceEnergy)

/**
 * Everything the app has worked out about the user (M9-01), with the user's
 * corrections over the facts they can correct (M9-02). The "What it knows
 * about you" page and the coach's `get_learned_facts` tool both read it, so
 * the coach quotes what the page shows. The rows are the user's live rows;
 * `sets` are the completed ones; `custom` keeps deleted exercises.
 */
export function knownFacts(input: {
  today: LocalDate
  timeZone: string
  workouts: readonly Workout[]
  slots: readonly WorkoutExercise[]
  sets: readonly WorkoutSet[]
  custom: readonly Exercise[]
  // One weight per day, oldest first (`dailyWeights`).
  weights: readonly DailyWeight[]
  meals: readonly Meal[]
  items: readonly MealItem[]
  corrections: readonly FactCorrection[]
}) {
  const { today, timeZone, workouts, sets, custom, meals, items } = input
  const corrections = latestCorrections(input.corrections)
  const entries = summarizeHistory({ workouts, slots: input.slots, sets, load: loadRules(custom) })
  const lifts = journeyLifts({ workouts, sets, custom })
  const foodDays = journeyFoodDays(meals, items)
  const customRest = new Map(custom.map(({ id, defaultRestS }) => [id, defaultRestS]))
  const itemsByMeal = Map.groupBy(items, ({ mealId }) => mealId)
  const factMeals: FactMeal[] = meals.map(({ id, localDate, mealType }) => ({
    localDate,
    mealType,
    names: (itemsByMeal.get(id) ?? []).map(({ name }) => name),
  }))

  return {
    body: {
      maintenance: maintenanceFact({ today, foodDays, weights: input.weights }, corrections),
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
  }
}

export type KnownFacts = ReturnType<typeof knownFacts>

export type MeasuredMaintenance =
  { kcal: number; source: 'own' } | { kcal: number; source: 'log'; foodDays: number }

/**
 * The maintenance energy the energy target is built on (M9-04): the user's
 * correction when there is one, else the learned figure with the number of
 * logged days behind it; null while it is still being learned. It is the same
 * fact "What it knows about you" shows, so the target calculator and the page
 * never disagree.
 */
export function measuredMaintenance(input: {
  today: LocalDate
  weights: readonly DailyWeight[]
  meals: readonly Meal[]
  items: readonly MealItem[]
  corrections: readonly FactCorrection[]
}): MeasuredMaintenance | null {
  const fact = maintenanceFact(
    {
      today: input.today,
      foodDays: journeyFoodDays(input.meals, input.items),
      weights: input.weights,
    },
    latestCorrections(input.corrections),
  )
  switch (fact.status) {
    case 'corrected':
      return { kcal: fact.value.kcal, source: 'own' }
    case 'known':
      return { kcal: fact.value.kcal, source: 'log', foodDays: fact.basis.count }
    case 'learning':
      return null
  }
}
