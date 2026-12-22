import { describe, expect, it } from 'vitest'

import { factCorrectionSchema } from '../schemas/fact-correction.ts'
import { mealItemSchema, mealSchema } from '../schemas/food.ts'
import { localDateSchema } from '../schemas/row.ts'
import { knownFacts, measuredMaintenance } from './known-facts.ts'
import { addDays } from './nutrition.ts'

const empty = {
  today: localDateSchema.parse('2026-12-02'),
  timeZone: 'Asia/Kuala_Lumpur',
  workouts: [],
  slots: [],
  sets: [],
  custom: [],
  weights: [],
  meals: [],
  items: [],
  corrections: [],
}

describe('knownFacts', () => {
  it('is still learning every fact with no records', () => {
    const facts = knownFacts(empty)
    expect(
      [
        facts.body.maintenance,
        facts.training.days,
        facts.training.start,
        facts.training.rest,
        facts.training.pace,
        facts.food.weekendProtein,
        facts.food.breakfast,
      ].map(({ status }) => status),
    ).toEqual(Array.from({ length: 7 }, () => 'learning'))
  })

  it("puts the user's correction over a fact still being learned", () => {
    const correction = factCorrectionSchema.parse({
      id: '0193a000-0000-7000-8000-000000000001',
      userId: null,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
      deletedAt: null,
      correction: { fact: 'startTime', hour: 19, minute: 30 },
    })
    const { training } = knownFacts({ ...empty, corrections: [correction] })
    expect(training.start).toMatchObject({
      status: 'corrected',
      value: { hour: 19, minute: 30 },
      learned: { status: 'learning' },
    })
    expect(training.days.status).toBe('learning')
  })
})

const row = (index: number) => ({
  id: `0193a000-0000-7000-8000-${String(index).padStart(12, '0')}`,
  userId: null,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
  deletedAt: null,
})

// One 2,600 kcal meal a day on the 20 days before `empty.today`, and a
// weigh-in every other day over four weeks rising 0.35 kg a week.
const meals = Array.from({ length: 20 }, (_, index) =>
  mealSchema.parse({
    ...row(index + 1),
    eatenAt: '2026-11-20T04:00:00.000Z',
    localDate: addDays(empty.today, index - 20),
    mealType: 'lunch',
    name: null,
    photoKey: null,
  }),
)
const items = meals.map(({ id }, index) =>
  mealItemSchema.parse({
    ...row(index + 101),
    mealId: id,
    position: 0,
    name: 'Nasi lemak',
    grams: 900,
    proteinG: 120,
    kcal: 2600,
    source: 'manual',
    aiRaw: null,
  }),
)
const weights = Array.from({ length: 14 }, (_, index) => ({
  localDate: addDays(empty.today, 2 * index - 26),
  weightKg: 60 + (0.35 / 7) * (2 * index),
}))

describe('measuredMaintenance', () => {
  it('is null while the fact is still being learned', () => {
    expect(measuredMaintenance({ ...empty, meals: meals.slice(0, 13), items, weights })).toBeNull()
  })

  it('is the learned figure with the logged days behind it', () => {
    // 2,600 kcal less 0.35 kg a week at 7,700 kcal a kg.
    expect(measuredMaintenance({ ...empty, meals, items, weights })).toEqual({
      kcal: 2215,
      source: 'log',
      foodDays: 20,
    })
  })

  it("puts the user's own figure over the learned one", () => {
    const correction = factCorrectionSchema.parse({
      ...row(999),
      correction: { fact: 'maintenanceEnergy', kcal: 2500 },
    })
    expect(
      measuredMaintenance({ ...empty, meals, items, weights, corrections: [correction] }),
    ).toEqual({ kcal: 2500, source: 'own' })
  })
})
