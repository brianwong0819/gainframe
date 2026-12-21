import { describe, expect, it } from 'vitest'

import { BUILT_IN_EXERCISES, builtInId } from '../built-in-exercises.ts'
import { bodyWeightOn, cardioEnergy, cardioMet } from './cardio-energy.ts'
import { exerciseLogType } from './workout.ts'

const STAIRS = builtInId(164)
const CUSTOM = '01960000-0000-7000-8000-000000000001'

const set = (fields: { exerciseId?: string; durationS?: number; energyKcal?: number | null }) => ({
  exerciseId: STAIRS,
  durationS: 20 * 60,
  energyKcal: null,
  ...fields,
})

describe('cardioMet', () => {
  it('has a MET for every built-in cardio entry and no other', () => {
    for (const exercise of BUILT_IN_EXERCISES) {
      expect(cardioMet(exercise.id) !== null, exercise.nameEn).toBe(
        exerciseLogType(exercise) === 'cardio',
      )
    }
    expect(cardioMet(STAIRS)).toBe(9.3)
    expect(cardioMet(builtInId(1))).toBeNull()
    expect(cardioMet(CUSTOM)).toBeNull()
  })
})

describe('cardioEnergy', () => {
  it('estimates MET × kg × hours', () => {
    // 9.3 × 60 kg × 1/3 h = 186
    expect(cardioEnergy([set({})], 60)).toEqual({ kcal: 186, estimated: true })
  })

  it('takes the machine figure over the estimate', () => {
    expect(cardioEnergy([set({ energyKcal: 210 })], 60)).toEqual({ kcal: 210, estimated: false })
    expect(cardioEnergy([set({ energyKcal: 210 })], null)).toEqual({ kcal: 210, estimated: false })
  })

  it('adds machine figures and estimates, marked as estimated', () => {
    expect(cardioEnergy([set({ energyKcal: 100 }), set({})], 60)).toEqual({
      kcal: 286,
      estimated: true,
    })
  })

  it('has no figure without a body weight or a MET', () => {
    expect(cardioEnergy([set({})], null)).toBeNull()
    expect(cardioEnergy([set({ exerciseId: CUSTOM })], 60)).toBeNull()
    expect(cardioEnergy([], 60)).toBeNull()
  })
})

describe('bodyWeightOn', () => {
  const rows = [
    { localDate: '2026-12-01', weightKg: 60 },
    { localDate: '2026-12-10', weightKg: 61 },
  ]

  it('takes the last weigh-in on or before the day', () => {
    expect(bodyWeightOn(rows, '2026-12-10')).toBe(61)
    expect(bodyWeightOn(rows, '2026-12-05')).toBe(60)
  })

  it('falls back to the first weigh-in after the day, else null', () => {
    expect(bodyWeightOn(rows, '2026-11-01')).toBe(60)
    expect(bodyWeightOn([], '2026-12-05')).toBeNull()
  })
})
