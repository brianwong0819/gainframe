import { describe, expect, it } from 'vitest'

import { fullDays, mainMealCount, type MealDay } from './full-days.ts'

const day = (mainMeals: number, kcal: number, meals = mainMeals): MealDay => ({
  mainMeals,
  kcal,
  meals,
})
const repeat = (count: number, each: MealDay) => Array.from({ length: count }, () => each)

describe('mainMealCount', () => {
  it('counts breakfast, lunch and dinner once each and no snack', () => {
    expect(mainMealCount(['lunch', 'snack', 'lunch', 'dinner'])).toBe(2)
    expect(mainMealCount(['snack'])).toBe(0)
  })
})

describe('fullDays', () => {
  it('leaves out days with one meal, even when they are most of the log', () => {
    const full = repeat(5, day(3, 2800))
    expect(fullDays([...full, ...repeat(15, day(1, 700))])).toEqual({ full, partialDays: 15 })
  })

  it('leaves out a day without dinner when the user usually eats three meals', () => {
    const full = repeat(10, day(3, 2800))
    expect(fullDays([...full, day(2, 1700)])).toEqual({ full, partialDays: 1 })
  })

  it('keeps a day with a skipped meal but most of the usual energy', () => {
    const days = [...repeat(10, day(3, 2800)), day(2, 2100)]
    expect(fullDays(days)).toEqual({ full: days, partialDays: 0 })
  })

  it('keeps a light day with every usual meal', () => {
    const days = [...repeat(10, day(3, 2800)), day(3, 1500)]
    expect(fullDays(days)).toEqual({ full: days, partialDays: 0 })
  })

  it('keeps every day of a user who eats twice a day, with a third meal at weekends', () => {
    const week = [...repeat(5, day(2, 2300)), ...repeat(2, day(3, 3200))]
    expect(fullDays([...week, ...week, ...week]).partialDays).toBe(0)
  })

  it('counts a day without a meal as neither full nor partly logged', () => {
    expect(fullDays([day(3, 2800), day(0, 0)])).toEqual({ full: [day(3, 2800)], partialDays: 0 })
  })

  it('finds no full day when every day has one meal or a snack', () => {
    expect(fullDays([...repeat(6, day(1, 700)), day(0, 200, 1)])).toEqual({
      full: [],
      partialDays: 7,
    })
  })
})
