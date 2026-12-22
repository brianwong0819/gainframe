import { describe, expect, it } from 'vitest'

import { factCorrectionSchema } from '../schemas/fact-correction.ts'
import { localDateSchema } from '../schemas/row.ts'
import { knownFacts } from './known-facts.ts'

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
