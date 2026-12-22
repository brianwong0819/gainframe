import { BUILT_IN_EXERCISES } from '../built-in-exercises.ts'
import { domainConfig } from '../config.ts'
import type { BodyMeasurement } from '../schemas/body-measurement.ts'
import type { Exercise } from '../schemas/exercise.ts'
import type { FactCorrection } from '../schemas/fact-correction.ts'
import type { Meal, MealItem } from '../schemas/food.ts'
import type { Plan, PlanItem } from '../schemas/plan.ts'
import type { LocalDate } from '../schemas/row.ts'
import type { Workout, WorkoutExercise, WorkoutSet } from '../schemas/workout.ts'
import type { DailyWeight } from './body-weight.ts'
import { type Corrections, latestCorrections, withCorrection } from './fact-corrections.ts'
import { gainVerdict } from './gain-verdict.ts'
import { journeyFoodDays, journeyLifts } from './journey.ts'
import { liftPace, restGaps, restHabit, startTime, trainingDays, weekday } from './learned-facts.ts'
import {
  type FactMeal,
  maintenanceEnergy,
  usualBreakfast,
  weekendProtein,
} from './learned-facts-food.ts'
import type { Portion } from './food-library.ts'
import { foodKey, nutritionTotals } from './nutrition.ts'
import { activePlanOf } from './plan.ts'
import { planRests } from './plan-rest.ts'
import { exerciseLogType, loadRules } from './workout.ts'
import { summarizeHistory, type WorkoutSummaryEntry } from './workout-summary.ts'

const builtInById = new Map(BUILT_IN_EXERCISES.map((exercise) => [exercise.id, exercise]))

const maintenanceFact = (
  input: Parameters<typeof maintenanceEnergy>[0],
  corrections: Corrections,
) => withCorrection(maintenanceEnergy(input), corrections.maintenanceEnergy)

const routineFacts = (
  input: { today: LocalDate; timeZone: string; entries: readonly WorkoutSummaryEntry[] },
  corrections: Corrections,
) => ({
  days: withCorrection(
    trainingDays({
      today: input.today,
      workoutDates: input.entries.map(({ workout }) => workout.localDate),
    }),
    corrections.trainingDays,
  ),
  start: withCorrection(startTime(input), corrections.startTime),
})

const breakfastFact = (input: {
  today: LocalDate
  meals: readonly Meal[]
  items: readonly MealItem[]
}) => {
  // In the order the user logged them, which orders foods equally regular.
  const ordered = input.items.toSorted((a, b) => a.position - b.position)
  const itemsByMeal = Map.groupBy(ordered, ({ mealId }) => mealId)
  const meals: FactMeal[] = input.meals.map(({ id, localDate, mealType }) => ({
    localDate,
    mealType,
    names: (itemsByMeal.get(id) ?? []).map(({ name }) => name),
  }))
  return usualBreakfast({ today: input.today, meals })
}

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
  plans: readonly Plan[]
  planItems: readonly PlanItem[]
  // One weight per day, oldest first (`dailyWeights`).
  weights: readonly DailyWeight[]
  measurements: readonly BodyMeasurement[]
  meals: readonly Meal[]
  items: readonly MealItem[]
  corrections: readonly FactCorrection[]
}) {
  const { today, timeZone, workouts, sets, custom, meals, items } = input
  const corrections = latestCorrections(input.corrections)
  const entries = summarizeHistory({ workouts, slots: input.slots, sets, load: loadRules(custom) })
  const lifts = journeyLifts({ workouts, sets, custom })
  const foodDays = journeyFoodDays(meals, items)
  const customById = new Map(custom.map((exercise) => [exercise.id, exercise]))
  const exerciseOf = (id: string) => builtInById.get(id) ?? customById.get(id)
  const exerciseRestS = (id: string) => exerciseOf(id)?.defaultRestS ?? null
  const planId = activePlanOf(input.plans)?.id
  const rests = planRests(
    input.planItems.filter((item) => item.planId === planId),
    (id) => ({ restS: exerciseRestS(id), logType: exerciseLogType(exerciseOf(id) ?? {}) }),
  )

  return {
    body: {
      maintenance: maintenanceFact({ today, foodDays, weights: input.weights }, corrections),
      gain: gainVerdict({ today, measurements: input.measurements, weights: input.weights }),
    },
    training: {
      ...routineFacts({ today, timeZone, entries }, corrections),
      rest: restHabit(restGaps({ entries, exerciseRestS, planRests: rests, timeZone }), rests),
      pace: liftPace({ today, lifts }),
    },
    food: {
      weekendProtein: weekendProtein({ today, foodDays }),
      breakfast: breakfastFact({ today, meals, items }),
    },
  }
}

export type KnownFacts = ReturnType<typeof knownFacts>

export type MeasuredMaintenance =
  { kcal: number; source: 'own' } | { kcal: number; source: 'log'; foodDays: number }

/**
 * The maintenance energy the energy target is built on (M9-04): the user's
 * correction when there is one, else the learned figure with the number of
 * full days behind it; null while it is still being learned. It is the same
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

/**
 * The foods of the usual breakfast (M9-04), the most regular first, each as
 * eaten on the latest day with it at breakfast: a food logged twice that
 * morning counts twice. The day is the meal's `localDate`, so an old breakfast
 * logged late does not count as the latest. Empty while the fact is being
 * learned or no food is regular. It is the fact "What it knows about you"
 * shows. The rows are the user's live rows.
 */
export function usualBreakfastFoods(input: {
  today: LocalDate
  meals: readonly Meal[]
  items: readonly MealItem[]
}): (Portion & { name: string })[] {
  const fact = breakfastFact(input)
  if (fact.status !== 'known') return []
  const dayOf = new Map(
    input.meals
      .filter(({ mealType, localDate }) => mealType === 'breakfast' && localDate <= input.today)
      .map(({ id, localDate }) => [id, localDate]),
  )
  return fact.value.foods.map((name) => {
    const eaten = input.items.flatMap((item) => {
      const day = dayOf.get(item.mealId)
      return day === undefined || foodKey(item.name) !== foodKey(name) ? [] : [{ ...item, day }]
    })
    const latest = eaten.reduce((day, item) => (item.day > day ? item.day : day), '')
    const rows = eaten.filter(({ day }) => day === latest)
    return {
      name,
      grams: rows.reduce((total, { grams }) => total + grams, 0),
      ...nutritionTotals(rows),
    }
  })
}

/**
 * The local hour from which the evening protein push no longer comes (M9-04).
 * `proteinPace.toHour`, unless the user usually starts late enough that the
 * workout ends around then: on one of the usual training days the window stays
 * open until `hoursAfterStart` hours after the usual start, up to
 * `latestHour`. A start time that varies, or a day outside the routine, says
 * nothing about how late the evening goes, so the default holds; while the
 * training days are not known, or none is regular, every day counts.
 */
export function proteinNudgeEndHour(
  input: Pick<
    Parameters<typeof knownFacts>[0],
    'today' | 'timeZone' | 'workouts' | 'slots' | 'sets' | 'custom' | 'corrections'
  >,
): number {
  const { today, timeZone, workouts, slots, sets } = input
  const { toHour } = domainConfig.proteinPace
  const { hoursAfterStart, latestHour } = domainConfig.proteinNudgeWindow
  const entries = summarizeHistory({ workouts, slots, sets, load: loadRules(input.custom) })
  const { days, start } = routineFacts(
    { today, timeZone, entries },
    latestCorrections(input.corrections),
  )
  if (start.status === 'learning' || (start.status === 'known' && !start.value.steady)) {
    return toHour
  }
  const weekdays = days.status === 'learning' ? [] : days.value.weekdays
  if (weekdays.length > 0 && !weekdays.includes(weekday(today))) return toHour
  const end = start.value.hour + start.value.minute / 60 + hoursAfterStart
  return Math.min(Math.max(end, toHour), latestHour)
}
