import { describe, expect, it } from 'vitest'

import { domainConfig } from '../config.ts'
import type { MealType } from '../schemas/food.ts'
import { localDateSchema } from '../schemas/row.ts'
import {
  addDays,
  habitualFoods,
  mealTimeOn,
  mealTypeAt,
  movedMealTime,
  nutritionTotals,
  pastFoods,
  reestimatedFigures,
  scalePortion,
  suggestGapFoods,
} from './nutrition.ts'

describe('nutritionTotals', () => {
  it('is zero without items', () => {
    expect(nutritionTotals([])).toEqual({ proteinG: 0, kcal: 0 })
  })

  it('sums the live items and skips deleted ones', () => {
    const items = [
      { proteinG: 32.5, kcal: 610, deletedAt: null },
      { proteinG: 6, kcal: 78, deletedAt: null },
      { proteinG: 25, kcal: 120, deletedAt: '2026-11-22T12:00:00.000Z' },
    ]
    expect(nutritionTotals(items)).toEqual({ proteinG: 38.5, kcal: 688 })
  })

  it('does not round the sum', () => {
    const items = [
      { proteinG: 0.4, kcal: 1.4, deletedAt: null },
      { proteinG: 0.4, kcal: 1.4, deletedAt: null },
    ]
    expect(nutritionTotals(items)).toEqual({ proteinG: 0.8, kcal: 2.8 })
  })
})

describe('movedMealTime', () => {
  const zone = 'Asia/Kuala_Lumpur'
  const now = '2026-12-21T12:34:00.000Z' // 20:34 on 21 December in Kuala Lumpur
  const day = (date: string) => localDateSchema.parse(date)
  // 00:30 on 21 December in Kuala Lumpur.
  const supper = { eatenAt: '2026-12-20T16:30:00.000Z', mealType: 'snack' as const }
  // 13:10 on 20 December in Kuala Lumpur.
  const lunch = { eatenAt: '2026-12-20T05:10:00.000Z', mealType: 'lunch' as const }

  it('keeps a supper after midnight at its real time on the day before', () => {
    expect(movedMealTime(supper, day('2026-12-20'), zone, now)).toBe(supper.eatenAt)
  })

  it('keeps the time of a meal moved back to the day of its clock', () => {
    expect(movedMealTime(supper, day('2026-12-21'), zone, now)).toBe(supper.eatenAt)
    expect(movedMealTime(lunch, day('2026-12-20'), zone, now)).toBe(lunch.eatenAt)
  })

  it('times a supper after midnight as usual further back', () => {
    expect(movedMealTime(supper, day('2026-12-19'), zone, now)).toBe('2026-12-19T08:00:00.000Z')
  })

  it('gives a daytime meal the usual time of its type on an earlier day', () => {
    expect(movedMealTime(lunch, day('2026-12-19'), zone, now)).toBe('2026-12-19T05:00:00.000Z')
  })

  it('takes a meal of an earlier day to now when moved to today', () => {
    expect(movedMealTime(lunch, day('2026-12-21'), zone, now)).toBe(now)
  })

  it('reads the small hours from the clock across a daylight saving change', () => {
    // 03:30 on 8 March 2026 in Los Angeles, just after the clocks went forward.
    const early = { eatenAt: '2026-03-08T10:30:00.000Z', mealType: 'snack' as const }
    const la = 'America/Los_Angeles'
    expect(movedMealTime(early, day('2026-03-07'), la, now)).toBe(early.eatenAt)
    // 13:00 is 21:00 UTC before the change and 20:00 UTC after it.
    const noon = { eatenAt: '2026-03-10T20:00:00.000Z', mealType: 'lunch' as const }
    expect(movedMealTime(noon, day('2026-03-07'), la, now)).toBe('2026-03-07T21:00:00.000Z')
    expect(movedMealTime(noon, day('2026-03-09'), la, now)).toBe('2026-03-09T20:00:00.000Z')
  })
})

describe('mealTimeOn', () => {
  const zone = 'Asia/Kuala_Lumpur'
  const now = '2026-12-21T12:34:00.000Z' // 20:34 on 21 December in Kuala Lumpur

  it('is now for a meal logged today', () => {
    expect(mealTimeOn(localDateSchema.parse('2026-12-21'), 'breakfast', zone, now)).toBe(now)
  })

  it('is the usual time of the meal type on an earlier day', () => {
    expect(mealTimeOn(localDateSchema.parse('2026-12-20'), 'breakfast', zone, now)).toBe(
      '2026-12-20T00:00:00.000Z',
    )
    expect(mealTimeOn(localDateSchema.parse('2026-12-20'), 'dinner', zone, now)).toBe(
      '2026-12-20T11:00:00.000Z',
    )
  })

  it('names the same meal type from the usual time it gives', () => {
    for (const type of ['breakfast', 'lunch', 'snack', 'dinner'] as const) {
      const instant = mealTimeOn(localDateSchema.parse('2026-12-19'), type, 'UTC', now)
      expect(mealTypeAt(new Date(instant).getUTCHours())).toBe(type)
    }
  })
})

describe('mealTypeAt', () => {
  it('names the meal from the hour', () => {
    expect([4, 5, 10, 11, 14, 15, 16, 17, 21, 22, 23].map(mealTypeAt)).toEqual([
      'snack',
      'breakfast',
      'breakfast',
      'lunch',
      'lunch',
      'snack',
      'snack',
      'dinner',
      'dinner',
      'snack',
      'snack',
    ])
  })
})

describe('pastFoods', () => {
  const item = (
    name: string,
    createdAt: string,
    proteinG = 10,
    deletedAt: string | null = null,
  ) => ({
    name,
    grams: 100,
    proteinG,
    kcal: 100,
    createdAt,
    deletedAt,
  })
  const items = [
    item('Egg', '2026-11-20T01:00:00.000Z', 6),
    item('Chicken rice', '2026-11-21T04:00:00.000Z'),
    item('egg ', '2026-11-22T01:00:00.000Z', 7),
    item('Milo', '2026-11-22T02:00:00.000Z'),
    item('Tofu', '2026-11-22T03:00:00.000Z', 10, '2026-11-22T03:10:00.000Z'),
  ]

  it('merges names that differ only in case and spacing, keeping the latest figures', () => {
    const [egg] = pastFoods(items, 'frequent')
    expect(egg).toEqual({
      name: 'egg ',
      grams: 100,
      proteinG: 7,
      kcal: 100,
      count: 2,
      lastAt: '2026-11-22T01:00:00.000Z',
    })
  })

  it('orders by count then recency, or by recency, and skips deleted items', () => {
    expect(pastFoods(items, 'frequent').map((food) => food.name)).toEqual([
      'egg ',
      'Milo',
      'Chicken rice',
    ])
    expect(pastFoods(items, 'recent').map((food) => food.name)).toEqual([
      'Milo',
      'egg ',
      'Chicken rice',
    ])
  })

  it('is empty without items', () => {
    expect(pastFoods([], 'frequent')).toEqual([])
  })
})

describe('habitualFoods', () => {
  const today = localDateSchema.parse('2026-11-28')
  const item = (name: string, localDate: string, deletedAt: string | null = null) => ({
    name,
    grams: 100,
    proteinG: 10,
    kcal: 100,
    createdAt: `${localDate}T04:00:00.000Z`,
    deletedAt,
    localDate: localDateSchema.parse(localDate),
  })

  it('keeps foods eaten on at least three different days, not three meals on one day', () => {
    const items = [
      item('Egg', '2026-11-20'),
      item('Egg', '2026-11-24'),
      item('egg', '2026-11-28'),
      item('Milo', '2026-11-28'),
      item('Milo', '2026-11-28'),
      item('Milo', '2026-11-28'),
      item('Tofu', '2026-11-27'),
    ]
    expect(habitualFoods(items, today).map((food) => food.name)).toEqual(['egg'])
  })

  it('looks back 30 days including today, and skips deleted items', () => {
    const items = [
      item('Oats', '2026-10-29'),
      item('Oats', '2026-11-10'),
      item('Oats', '2026-11-11'),
      item('Rice', '2026-10-30'),
      item('Rice', '2026-11-10'),
      item('Rice', '2026-11-11'),
      item('Fish', '2026-11-10'),
      item('Fish', '2026-11-11'),
      item('Fish', '2026-11-12', '2026-11-12T05:00:00.000Z'),
    ]
    expect(habitualFoods(items, today).map((food) => food.name)).toEqual(['Rice'])
  })

  it('orders by days eaten, then by how recently', () => {
    const items = [
      ...['2026-11-01', '2026-11-02', '2026-11-03'].map((d) => item('Rice', d)),
      ...['2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23'].map((d) => item('Egg', d)),
      ...['2026-11-25', '2026-11-26', '2026-11-27'].map((d) => item('Milo', d)),
    ]
    expect(habitualFoods(items, today).map((food) => food.name)).toEqual(['Egg', 'Milo', 'Rice'])
  })

  it('is empty without items', () => {
    expect(habitualFoods([], today)).toEqual([])
  })
})

describe('addDays', () => {
  it('moves across months and years', () => {
    expect(addDays(localDateSchema.parse('2026-11-30'), 1)).toBe('2026-12-01')
    expect(addDays(localDateSchema.parse('2027-01-01'), -1)).toBe('2026-12-31')
  })
})

describe('scalePortion', () => {
  it('scales protein and energy with the grams', () => {
    expect(scalePortion({ grams: 200, proteinG: 30, kcal: 500 }, 150)).toEqual({
      grams: 150,
      proteinG: 22.5,
      kcal: 375,
    })
  })
})

describe('reestimatedFigures', () => {
  it('sums the estimate and scales it to the portion', () => {
    const estimate = [
      { grams: 300, proteinG: 10, kcal: 400, nutrients: 'table' as const },
      { grams: 100, proteinG: 20, kcal: 200, nutrients: 'table' as const },
    ]
    expect(reestimatedFigures(200, estimate)).toEqual({
      grams: 200,
      proteinG: 15,
      kcal: 300,
      nutrients: 'table',
    })
  })

  it('is tagged model when any item has model figures, and null without items', () => {
    const estimate = [
      { grams: 100, proteinG: 5, kcal: 100, nutrients: 'table' as const },
      { grams: 100, proteinG: 5, kcal: 100, nutrients: 'model' as const },
    ]
    expect(reestimatedFigures(100, estimate)?.nutrients).toBe('model')
    expect(reestimatedFigures(100, [])).toBeNull()
  })
})

describe('suggestGapFoods', () => {
  const today = localDateSchema.parse('2026-11-29')
  const food = (name: string, proteinG: number, kcal: number) => ({
    name,
    grams: 100,
    proteinG,
    kcal,
    count: 3,
    lastAt: '2026-11-22T00:00:00.000Z',
  })
  const eaten = (name: string, days: number[], mealType: MealType = 'lunch') =>
    days.map((day) => ({ name, localDate: addDays(today, -day), mealType }))
  const rendang = food('Rendang chicken', 15, 195)
  const chicken = food('Chicken breast', 31, 165)
  const shake = food('Whey shake', 24, 109)
  const nasi = food('Nasi lemak', 12, 650)
  const egg = food('Egg', 6, 78)
  const all = [rendang, chicken, shake, nasi, egg]
  const history = all.flatMap((f) => eaten(f.name, [1, 2, 3]))
  const at = (gapG: number, kcalLeft: number | null = 600, mealType: MealType = 'lunch') => ({
    gapG,
    kcalLeft,
    mealType,
    today,
  })
  const names = (foods: readonly { name: string }[]) => foods.map((f) => f.name)

  it('suggests nothing once the target is met or without foods', () => {
    expect(suggestGapFoods([], history, at(40))).toEqual([])
    expect(suggestGapFoods(all, history, at(0))).toEqual([])
    expect(suggestGapFoods(all, history, at(-5))).toEqual([])
  })

  it('lists at most three, closest fits first', () => {
    const fill = suggestGapFoods(all, history, at(14))
    expect(fill).toHaveLength(domainConfig.gapFoods.max)
    expect(names(fill)[0]).toBe('Rendang chicken')
    expect(fill[0]).toMatchObject({ leftG: 0 })
  })

  it('says how much protein each leaves to go', () => {
    const fill = suggestGapFoods([egg], history, at(14))
    expect(fill[0]).toMatchObject({ name: 'Egg', leftG: 8 })
  })

  it('ranks a food that fits the energy left above one that blows it', () => {
    expect(names(suggestGapFoods([nasi, rendang], history, at(12, 200)))).toEqual([
      'Rendang chicken',
      'Nasi lemak',
    ])
  })

  it('prefers what is usually eaten at this meal and says so', () => {
    const withDinner = [
      ...eaten('Chicken breast', [1, 2, 3], 'lunch'),
      ...eaten('Whey shake', [1, 2, 3], 'dinner'),
    ]
    const fill = suggestGapFoods([chicken, shake], withDinner, at(30, 600, 'dinner'))
    expect(names(fill)[0]).toBe('Whey shake')
    expect(fill[0]?.usualNow).toBe(true)
    expect(fill[1]?.usualNow).toBe(false)
  })

  it('puts a food already eaten today below an equal one', () => {
    const twin = food('Tuna', 15, 195)
    const fill = suggestGapFoods([rendang, twin], [...history, ...eaten('Tuna', [0, 1, 2])], at(14))
    expect(names(fill)).toEqual(['Rendang chicken', 'Tuna'])
  })

  it('marks lean foods by protein per kcal', () => {
    const fill = suggestGapFoods([chicken, nasi], history, at(40, null))
    expect(fill.map((f) => [f.name, f.lean])).toEqual([
      ['Chicken breast', true],
      ['Nasi lemak', false],
    ])
  })

  it('skips foods without protein', () => {
    expect(suggestGapFoods([food('Rice', 0, 200)], history, at(10))).toEqual([])
  })
})
