import { domainConfig } from '../config.ts'
import type { MealType } from '../schemas/food.ts'
import type { LocalDate } from '../schemas/row.ts'
import { daysBetween, type DailyWeight } from './body-weight.ts'
import { weightRate } from './energy-calibration.ts'
import { fullDays } from './full-days.ts'
import type { LoggedFoodDay } from './journey.ts'
import { type FactUse, type LearnedFact, learning } from './learned-facts.ts'
import { addDays, foodKey } from './nutrition.ts'
import { weekDates } from './week.ts'

const config = domainConfig.learnedFacts
const { minWeighIns, minSpanDays } = domainConfig.energyCalibration

const mean = (values: readonly number[]) =>
  values.reduce((total, value) => total + value, 0) / values.length

// The full days (`fullDays`) from `days` days before `today` to yesterday,
// oldest first, with how many partly logged days were left out.
function finishedFullDays(foodDays: readonly LoggedFoodDay[], today: LocalDate, days: number) {
  const from = addDays(today, -days)
  return fullDays(
    foodDays
      .filter(({ localDate }) => localDate >= from && localDate < today)
      .toSorted((a, b) => a.localDate.localeCompare(b.localDate)),
  )
}

/**
 * The energy the user maintains weight on: the mean intake of the full
 * days of the last `energyDays` days less the weight trend over the same days
 * at `kcalPerKg`. It needs `energyMinFoodDays` full days and the weigh-ins
 * the energy target check needs (`weightRate`). It feeds the energy target,
 * which the M4-11 calibration already offers to change, so it carries no
 * action of its own.
 */
export function maintenanceEnergy(input: {
  today: LocalDate
  foodDays: readonly LoggedFoodDay[]
  weights: readonly DailyWeight[]
}): LearnedFact<{ kcal: number; intakeKcal: number; kgPerWeek: number }> {
  const uses: FactUse[] = ['energyTarget']
  const { full: days, partialDays } = finishedFullDays(
    input.foodDays,
    input.today,
    config.energyDays,
  )
  if (days.length < config.energyMinFoodDays) {
    return learning(uses, {
      unit: 'fullDays',
      have: days.length,
      need: config.energyMinFoodDays,
    })
  }
  const from = addDays(input.today, -config.energyDays)
  const weights = input.weights.filter(
    ({ localDate }) => localDate >= from && localDate <= input.today,
  )
  const rate = weightRate(weights)
  const first = days[0]
  const last = days.at(-1)
  if (rate === null || first === undefined || last === undefined) {
    const span =
      weights.length < 2
        ? 0
        : daysBetween(weights[0]?.localDate ?? from, weights.at(-1)?.localDate ?? from)
    return weights.length < minWeighIns
      ? learning(uses, { unit: 'weighIns', have: weights.length, need: minWeighIns })
      : learning(uses, { unit: 'days', have: span, need: minSpanDays })
  }
  const intakeKcal = mean(days.map(({ kcal }) => kcal))
  return {
    status: 'known',
    uses,
    basis: {
      unit: 'fullDays',
      count: days.length,
      from: first.localDate,
      to: last.localDate,
      partialDays,
    },
    value: {
      kcal: Math.round(intakeKcal - (rate.kgPerWeek * config.kcalPerKg) / 7),
      intakeKcal: Math.round(intakeKcal),
      kgPerWeek: rate.kgPerWeek,
    },
    action: null,
  }
}

/**
 * The mean protein of Saturdays and Sundays against the weekdays, over the
 * full days of the last `proteinDays` days: a weekend dinner left unlogged is
 * not a low-protein weekend.
 */
export function weekendProtein(input: {
  today: LocalDate
  foodDays: readonly LoggedFoodDay[]
}): LearnedFact<{ weekendG: number; weekdayG: number }> {
  const uses: FactUse[] = ['proteinNudge']
  const { full: days, partialDays } = finishedFullDays(
    input.foodDays,
    input.today,
    config.proteinDays,
  )
  const isWeekend = (date: LocalDate) => weekDates(date).indexOf(date) >= 5
  const weekend = days.filter(({ localDate }) => isWeekend(localDate))
  const weekdays = days.filter(({ localDate }) => !isWeekend(localDate))
  const first = days[0]
  const last = days.at(-1)
  if (first === undefined || last === undefined || weekdays.length < config.proteinMinWeekdays) {
    return learning(uses, {
      unit: 'fullDays',
      have: weekdays.length,
      need: config.proteinMinWeekdays,
    })
  }
  if (weekend.length < config.proteinMinWeekend) {
    return learning(uses, {
      unit: 'fullDays',
      have: weekend.length,
      need: config.proteinMinWeekend,
    })
  }
  return {
    status: 'known',
    uses,
    basis: {
      unit: 'fullDays',
      count: days.length,
      from: first.localDate,
      to: last.localDate,
      partialDays,
    },
    value: {
      weekendG: Math.round(mean(weekend.map(({ proteinG }) => proteinG))),
      weekdayG: Math.round(mean(weekdays.map(({ proteinG }) => proteinG))),
    },
    action: null,
  }
}

export interface FactMeal {
  localDate: LocalDate
  mealType: MealType
  // The names of the meal's live items.
  names: readonly string[]
}

/**
 * The food in at least `breakfastShare` of the days with a breakfast in the
 * last `breakfastDays` days, with the name as last logged; null when no food
 * is that regular. `foods` lists every food that regular, the most regular
 * first. It needs `breakfastMin` such days.
 */
export function usualBreakfast(input: {
  today: LocalDate
  meals: readonly FactMeal[]
}): LearnedFact<{ name: string | null; days: number; foods: string[] }> {
  const uses: FactUse[] = ['mealPrefill']
  const from = addDays(input.today, -config.breakfastDays)
  const breakfasts = input.meals
    .filter(
      ({ localDate, mealType }) =>
        mealType === 'breakfast' && localDate >= from && localDate <= input.today,
    )
    .toSorted((a, b) => a.localDate.localeCompare(b.localDate))
  const dates = [...new Set(breakfasts.map(({ localDate }) => localDate))]
  const first = dates[0]
  const last = dates.at(-1)
  if (first === undefined || last === undefined || dates.length < config.breakfastMin) {
    return learning(uses, { unit: 'foodDays', have: dates.length, need: config.breakfastMin })
  }
  const foods = new Map<string, { name: string; dates: Set<LocalDate> }>()
  for (const { localDate, names } of breakfasts) {
    for (const name of names) {
      const food = foods.get(foodKey(name)) ?? { name, dates: new Set<LocalDate>() }
      food.name = name
      food.dates.add(localDate)
      foods.set(foodKey(name), food)
    }
  }
  const regular = [...foods.values()]
    .filter((food) => food.dates.size / dates.length >= config.breakfastShare)
    .toSorted((a, b) => b.dates.size - a.dates.size)
  const top = regular[0]
  return {
    status: 'known',
    uses,
    basis: { unit: 'foodDays', count: dates.length, from: first, to: last },
    value: {
      name: top?.name ?? null,
      days: top?.dates.size ?? 0,
      foods: regular.map(({ name }) => name),
    },
    action: null,
  }
}
