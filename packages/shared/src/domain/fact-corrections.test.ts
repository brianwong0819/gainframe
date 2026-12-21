import { describe, expect, it } from 'vitest'

import {
  type FactCorrection,
  factCorrectionSchema,
  type FactCorrectionValue,
} from '../schemas/fact-correction.ts'
import { localDateSchema } from '../schemas/row.ts'
import { latestCorrections, withCorrection } from './fact-corrections.ts'
import { learning, type LearnedFact } from './learned-facts.ts'

let nextId = 0
const row = (
  correction: FactCorrectionValue,
  updatedAt: string,
  deletedAt: string | null = null,
): FactCorrection =>
  factCorrectionSchema.parse({
    id: `0193a000-0000-7000-8000-${String(++nextId).padStart(12, '0')}`,
    userId: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt,
    deletedAt,
    correction,
  })

describe('factCorrectionSchema', () => {
  it('takes each weekday once', () => {
    expect(() =>
      row({ fact: 'trainingDays', weekdays: [1, 3, 3] }, '2026-12-02T00:00:00.000Z'),
    ).toThrow()
    expect(() => row({ fact: 'trainingDays', weekdays: [0] }, '2026-12-02T00:00:00.000Z')).toThrow()
  })

  it('takes a time of day and a positive energy', () => {
    expect(() =>
      row({ fact: 'startTime', hour: 24, minute: 0 }, '2026-12-02T00:00:00.000Z'),
    ).toThrow()
    expect(() => row({ fact: 'maintenanceEnergy', kcal: 0 }, '2026-12-02T00:00:00.000Z')).toThrow()
  })
})

describe('latestCorrections', () => {
  it('is empty without corrections', () => {
    expect(latestCorrections([])).toEqual({})
  })

  it('keeps the most recently updated live row of each fact', () => {
    const rows = [
      row({ fact: 'maintenanceEnergy', kcal: 2600 }, '2026-12-05T00:00:00.000Z'),
      row({ fact: 'maintenanceEnergy', kcal: 2500 }, '2026-12-03T00:00:00.000Z'),
      row({ fact: 'trainingDays', weekdays: [5, 1, 3] }, '2026-12-02T00:00:00.000Z'),
      row({ fact: 'startTime', hour: 7, minute: 30 }, '2026-12-04T00:00:00.000Z'),
      row(
        { fact: 'startTime', hour: 19, minute: 0 },
        '2026-12-06T00:00:00.000Z',
        '2026-12-06T00:00:00.000Z',
      ),
    ]
    expect(latestCorrections(rows)).toEqual({
      maintenanceEnergy: { kcal: 2600 },
      trainingDays: { weekdays: [1, 3, 5] },
      startTime: { hour: 7, minute: 30 },
    })
  })

  it('hands a fact back to the rules once its rows are deleted', () => {
    const rows = [
      row(
        { fact: 'maintenanceEnergy', kcal: 2600 },
        '2026-12-05T00:00:00.000Z',
        '2026-12-05T00:00:00.000Z',
      ),
    ]
    expect(latestCorrections(rows)).toEqual({})
  })
})

describe('withCorrection', () => {
  const known: LearnedFact<{ kcal: number }> = {
    status: 'known',
    uses: ['energyTarget'],
    basis: {
      unit: 'foodDays',
      count: 20,
      from: localDateSchema.parse('2026-11-23'),
      to: localDateSchema.parse('2026-12-20'),
    },
    value: { kcal: 2700 },
    action: null,
  }

  it('leaves an uncorrected fact as the rules worked it out', () => {
    expect(withCorrection(known, undefined)).toBe(known)
  })

  it("puts the user's value over a known fact and keeps the learned one", () => {
    expect(withCorrection(known, { kcal: 2500 })).toEqual({
      status: 'corrected',
      uses: ['energyTarget'],
      value: { kcal: 2500 },
      learned: known,
    })
  })

  it('takes a correction before the rules know the fact', () => {
    const still = learning(['energyTarget'], { unit: 'foodDays', have: 3, need: 14 })
    expect(withCorrection(still, { kcal: 2500 })).toMatchObject({
      status: 'corrected',
      value: { kcal: 2500 },
      learned: still,
    })
  })
})
