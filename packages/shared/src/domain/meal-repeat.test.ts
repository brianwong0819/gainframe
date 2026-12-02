import { describe, expect, it } from 'vitest'

import type { MealType } from '../schemas/food.ts'
import { repeatOffer } from './meal-repeat.ts'

const DELETED = '2026-12-01T12:00:00.000Z'

function entry(
  mealType: MealType,
  eatenAt: string,
  names: string[],
  options: { deleted?: boolean; deletedItems?: string[] } = {},
) {
  return {
    meal: { mealType, eatenAt, deletedAt: options.deleted === true ? DELETED : null },
    items: [
      ...names.map((name) => ({ name, deletedAt: null })),
      ...(options.deletedItems ?? []).map((name) => ({ name, deletedAt: DELETED })),
    ],
  }
}

const habitFoods = [{ name: 'Egg' }, { name: 'Milk' }, { name: 'Chicken rice' }]
const breakfast = entry('breakfast', '2026-12-01T00:30:00.000Z', ['Egg', 'Milk'])

describe('repeatOffer', () => {
  it("offers yesterday's meal of the current type when all its items are habits", () => {
    expect(
      repeatOffer({ yesterday: [breakfast], today: [], habitFoods, mealType: 'breakfast' }),
    ).toBe(breakfast)
  })

  it('matches habit names ignoring case and outer spaces', () => {
    const meal = entry('breakfast', '2026-12-01T00:30:00.000Z', [' egg', 'MILK '])
    expect(repeatOffer({ yesterday: [meal], today: [], habitFoods, mealType: 'breakfast' })).toBe(
      meal,
    )
  })

  it('offers nothing for a meal of another type', () => {
    expect(repeatOffer({ yesterday: [breakfast], today: [], habitFoods, mealType: 'lunch' })).toBe(
      null,
    )
  })

  it('offers nothing when one item is not a habit food', () => {
    const meal = entry('breakfast', '2026-12-01T00:30:00.000Z', ['Egg', 'Roti canai'])
    expect(repeatOffer({ yesterday: [meal], today: [], habitFoods, mealType: 'breakfast' })).toBe(
      null,
    )
  })

  it('ignores deleted items when checking for habits', () => {
    const meal = entry('breakfast', '2026-12-01T00:30:00.000Z', ['Egg'], {
      deletedItems: ['Roti canai'],
    })
    expect(repeatOffer({ yesterday: [meal], today: [], habitFoods, mealType: 'breakfast' })).toBe(
      meal,
    )
  })

  it('offers nothing for a meal whose items were all deleted, or a deleted meal', () => {
    const emptied = entry('breakfast', '2026-12-01T00:30:00.000Z', [], { deletedItems: ['Egg'] })
    const deleted = entry('breakfast', '2026-12-01T00:30:00.000Z', ['Egg'], { deleted: true })
    expect(
      repeatOffer({ yesterday: [emptied, deleted], today: [], habitFoods, mealType: 'breakfast' }),
    ).toBe(null)
  })

  it('offers nothing once today has a meal of that type', () => {
    const today = [entry('breakfast', '2026-12-02T00:10:00.000Z', ['Toast'])]
    expect(repeatOffer({ yesterday: [breakfast], today, habitFoods, mealType: 'breakfast' })).toBe(
      null,
    )
  })

  it('still offers when the meal of that type today was deleted, or is of another type', () => {
    const today = [
      entry('breakfast', '2026-12-02T00:10:00.000Z', ['Toast'], { deleted: true }),
      entry('snack', '2026-12-01T23:00:00.000Z', ['Milk']),
    ]
    expect(repeatOffer({ yesterday: [breakfast], today, habitFoods, mealType: 'breakfast' })).toBe(
      breakfast,
    )
  })

  it('offers the latest of several qualifying meals', () => {
    const later = entry('breakfast', '2026-12-01T02:00:00.000Z', ['Milk'])
    expect(
      repeatOffer({ yesterday: [breakfast, later], today: [], habitFoods, mealType: 'breakfast' }),
    ).toBe(later)
  })

  it('offers nothing without a meal yesterday or without habit foods', () => {
    expect(repeatOffer({ yesterday: [], today: [], habitFoods, mealType: 'breakfast' })).toBe(null)
    expect(
      repeatOffer({ yesterday: [breakfast], today: [], habitFoods: [], mealType: 'breakfast' }),
    ).toBe(null)
  })
})
