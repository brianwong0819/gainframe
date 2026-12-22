import { describe, expect, it } from 'vitest'

import { localDateSchema } from '../schemas/row.ts'
import type { DailyWeight } from './body-weight.ts'
import type { LoggedFoodDay } from './journey.ts'
import {
  type FactMeal,
  maintenanceEnergy,
  usualBreakfast,
  weekendProtein,
} from './learned-facts-food.ts'
import { addDays } from './nutrition.ts'

const date = (text: string) => localDateSchema.parse(text)
const today = date('2026-12-21') // a Monday

// `count` days ending yesterday, each with `kcal` and `proteinG` (or the
// protein `proteinOf` the day gives).
const foodDays = (
  count: number,
  kcal: number,
  proteinOf: (day: ReturnType<typeof date>) => number = () => 120,
): LoggedFoodDay[] =>
  Array.from({ length: count }, (_, index) => {
    const localDate = addDays(today, index - count)
    return { localDate, kcal, proteinG: proteinOf(localDate), meals: 3, mainMeals: 3 }
  })

// A weigh-in every other day over the last four weeks, rising `kgPerWeek`.
const weights = (kgPerWeek: number, count = 14): DailyWeight[] =>
  Array.from({ length: count }, (_, index) => ({
    localDate: addDays(today, 2 * index - 26),
    weightKg: 60 + (kgPerWeek / 7) * (2 * index),
  }))

describe('maintenanceEnergy', () => {
  it('needs fourteen full days', () => {
    expect(
      maintenanceEnergy({ today, foodDays: foodDays(13, 2800), weights: weights(0.3) }),
    ).toEqual({
      status: 'learning',
      uses: ['energyTarget'],
      needs: { unit: 'fullDays', have: 13, need: 14 },
    })
  })

  it('needs the weigh-ins of the energy target check', () => {
    expect(
      maintenanceEnergy({ today, foodDays: foodDays(20, 2800), weights: weights(0.3, 5) }),
    ).toMatchObject({ status: 'learning', needs: { unit: 'weighIns', have: 5, need: 8 } })
    const close = Array.from({ length: 8 }, (_, index) => ({
      localDate: addDays(today, index - 8),
      weightKg: 60,
    }))
    expect(
      maintenanceEnergy({ today, foodDays: foodDays(20, 2800), weights: close }),
    ).toMatchObject({ status: 'learning', needs: { unit: 'days', have: 7, need: 14 } })
  })

  it('takes the weight trend off the mean intake', () => {
    // Gaining 0.35 kg a week on 2800 kcal: 0.35 × 7700 / 7 = 385 kcal above
    // maintenance. Today's meals do not count.
    const fact = maintenanceEnergy({
      today,
      foodDays: [
        ...foodDays(20, 2800),
        { localDate: today, kcal: 500, proteinG: 30, meals: 1, mainMeals: 1 },
      ],
      weights: weights(0.35),
    })
    expect(fact).toMatchObject({
      status: 'known',
      basis: {
        unit: 'fullDays',
        count: 20,
        from: date('2026-12-01'),
        to: date('2026-12-20'),
        partialDays: 0,
      },
      value: { kcal: 2415, intakeKcal: 2800 },
      action: null,
    })
  })

  it('is the same with half the days logged in part as with the full days alone', () => {
    const all = foodDays(28, 2800)
    const full = all.filter((_, index) => index % 2 === 0)
    const mixed = all.map((day, index) =>
      index % 2 === 0 ? day : { ...day, kcal: 700, proteinG: 35, meals: 1, mainMeals: 1 },
    )
    const alone = maintenanceEnergy({ today, foodDays: full, weights: weights(0.35) })
    const learned = maintenanceEnergy({ today, foodDays: mixed, weights: weights(0.35) })
    expect(alone).toMatchObject({ status: 'known', value: { kcal: 2415 } })
    expect(learned).toMatchObject({
      value: { kcal: 2415, intakeKcal: 2800 },
      basis: { unit: 'fullDays', count: 14, partialDays: 14 },
    })
  })

  it('counts every day of someone who eats twice a day', () => {
    const twice = foodDays(20, 2800).map((day) => ({ ...day, meals: 2, mainMeals: 2 }))
    expect(maintenanceEnergy({ today, foodDays: twice, weights: weights(0.35) })).toMatchObject({
      value: { kcal: 2415 },
      basis: { count: 20, partialDays: 0 },
    })
  })
})

describe('weekendProtein', () => {
  it('needs eight weekdays and four weekend days', () => {
    expect(weekendProtein({ today, foodDays: foodDays(7, 2500) })).toMatchObject({
      status: 'learning',
      needs: { unit: 'fullDays', have: 5, need: 8 },
    })
    const weekdaysOnly = foodDays(28, 2500).filter((_, index) => index % 7 < 5)
    expect(weekendProtein({ today, foodDays: weekdaysOnly })).toMatchObject({
      status: 'learning',
      needs: { unit: 'fullDays', have: 0, need: 4 },
    })
  })

  it('compares the weekend with the weekdays', () => {
    const weekend = new Set([5, 6])
    const fact = weekendProtein({
      today,
      foodDays: foodDays(28, 2500, (day) =>
        weekend.has((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7) ? 85 : 130,
      ),
    })
    expect(fact).toEqual({
      status: 'known',
      uses: ['proteinNudge'],
      basis: {
        unit: 'fullDays',
        count: 28,
        from: date('2026-11-23'),
        to: date('2026-12-20'),
        partialDays: 0,
      },
      value: { weekendG: 85, weekdayG: 130 },
      action: null,
    })
  })
})

describe('usualBreakfast', () => {
  const breakfasts = (count: number, names: (index: number) => string[]): FactMeal[] =>
    Array.from({ length: count }, (_, index) => ({
      localDate: addDays(today, -index),
      mealType: 'breakfast',
      names: names(index),
    }))

  it('needs eight breakfasts', () => {
    const lunches: FactMeal[] = breakfasts(10, () => ['Nasi lemak']).map((meal) => ({
      ...meal,
      mealType: 'lunch',
    }))
    expect(
      usualBreakfast({ today, meals: [...breakfasts(7, () => ['Oats']), ...lunches] }),
    ).toEqual({
      status: 'learning',
      uses: ['mealPrefill'],
      needs: { unit: 'foodDays', have: 7, need: 8 },
    })
  })

  it('names the food in half the breakfasts, as last logged', () => {
    const fact = usualBreakfast({
      today,
      meals: breakfasts(10, (index) =>
        index === 0
          ? ['Oats', 'Milk']
          : index % 2 === 0
            ? ['oats ']
            : [index === 1 ? 'Eggs' : 'Roti canai'],
      ),
    })
    expect(fact).toMatchObject({
      status: 'known',
      basis: { unit: 'foodDays', count: 10, from: date('2026-12-12'), to: today },
      value: { name: 'Oats', days: 5, foods: ['Oats'] },
    })
  })

  it('lists every food in half the breakfasts, the most regular first', () => {
    const fact = usualBreakfast({
      today,
      meals: breakfasts(10, (index) => [
        ...(index < 6 ? ['Milk'] : []),
        ...(index < 9 ? ['Oats'] : []),
        ...(index < 4 ? ['Banana'] : []),
      ]),
    })
    expect(fact).toMatchObject({ value: { name: 'Oats', days: 9, foods: ['Oats', 'Milk'] } })
  })

  it('names nothing when no food is that regular', () => {
    const foods = ['Oats', 'Roti canai', 'Eggs']
    expect(
      usualBreakfast({ today, meals: breakfasts(9, (index) => [foods[index % 3] ?? 'Oats']) }),
    ).toMatchObject({ status: 'known', value: { name: null, days: 0, foods: [] } })
  })
})
