import { describe, expect, it } from 'vitest'

import { domainConfig } from '../config.ts'
import { localDateSchema } from '../schemas/row.ts'
import { targetRate, weeklyRate } from './body-weight.ts'
import { energyCalibration, weightRate } from './energy-calibration.ts'
import { addDays } from './nutrition.ts'

const { days: DAYS, stepKcal } = domainConfig.energyCalibration
const today = localDateSchema.parse('2026-12-21')
const kcalTarget = 2800

// A daily weigh-in for each of the last `count` days, changing by
// `kgPerWeek` from 70 kg.
const weights = (kgPerWeek: number, count: number = DAYS) =>
  Array.from({ length: count }, (_, index) => ({
    localDate: addDays(today, index + 1 - count),
    weightKg: 70 + (kgPerWeek / 7) * index,
  }))

// `logged` full days at `kcal`, the rest of the span without one.
const food = (kcal: number, logged: number = DAYS) =>
  Array.from({ length: DAYS }, (_, index) =>
    index < logged
      ? { proteinG: 140, kcal, meals: 3, mainMeals: 3 }
      : { proteinG: 0, kcal: 0, meals: 0, mainMeals: 0 },
  )

const input = {
  today,
  weights: weights(0.05),
  foodDays: food(2800),
  kcalTarget,
  phase: 'bulk' as const,
  targetsSince: localDateSchema.parse('2026-11-01'),
}

describe('energyCalibration', () => {
  it('suggests one step more when a bulk gains too slowly on its target', () => {
    const result = energyCalibration(input)
    expect(result).toMatchObject({
      kind: 'change',
      direction: 1,
      fullDays: DAYS,
      averageKcal: 2800,
      toKcal: 2800 + stepKcal,
    })
    expect(result?.kgPerWeek).toBeCloseTo(0.05, 5)
  })

  it('says nothing while the rate is on target', () => {
    // 0.25 kg a week is about 0.35% of 70 kg.
    expect(energyCalibration({ ...input, weights: weights(0.25) })).toBeNull()
  })

  it('says nothing while the weekly rate the weight cards show is on target', () => {
    // Two fast weeks, then one at the planned pace: the trend is still too
    // fast, but the latest weekly change is not.
    const settled = Array.from({ length: DAYS }, (_, index) => ({
      localDate: addDays(today, index + 1 - DAYS),
      weightKg: index < 11 ? 70 + index * 0.1 : 71 + (index - 10) * 0.03,
    }))
    expect(weeklyRate(settled)?.pctPerWeek).toBeLessThan(targetRate('bulk').max)
    expect(weightRate(settled)?.pctPerWeek).toBeGreaterThan(targetRate('bulk').max)
    expect(energyCalibration({ ...input, weights: settled })).toBeNull()
  })

  it('suggests one step less when a bulk gains too fast', () => {
    expect(energyCalibration({ ...input, weights: weights(0.6) })).toMatchObject({
      kind: 'change',
      direction: -1,
      toKcal: 2800 - stepKcal,
    })
  })

  it('steps from the intake when it is already past the target', () => {
    expect(energyCalibration({ ...input, foodDays: food(3020) })).toMatchObject({
      kind: 'change',
      toKcal: 3150,
    })
  })

  it('asks to eat to the target when the intake explains the slow gain', () => {
    expect(energyCalibration({ ...input, foodDays: food(2500) })).toMatchObject({
      kind: 'followTarget',
      direction: 1,
      averageKcal: 2500,
    })
  })

  it('asks for a fuller log with too few full days', () => {
    expect(energyCalibration({ ...input, foodDays: food(2800, 6) })).toMatchObject({
      kind: 'logMore',
      fullDays: 6,
      minLoggedDays: domainConfig.energyCalibration.minLoggedDays,
    })
  })

  it('leaves partly logged days out of the average', () => {
    const lunchOnly = { proteinG: 40, kcal: 700, meals: 1, mainMeals: 1 }
    const foodDays = food(2800).map((day, index) => (index % 2 === 0 ? day : lunchOnly))
    expect(energyCalibration({ ...input, foodDays })).toMatchObject({
      kind: 'change',
      fullDays: 11,
      averageKcal: 2800,
    })
  })

  it('follows the phase: a cut losing too slowly gets less energy', () => {
    expect(energyCalibration({ ...input, phase: 'cut', weights: weights(-0.1) })).toMatchObject({
      kind: 'change',
      direction: -1,
      toKcal: 2650,
    })
  })

  it('stays hidden without a phase', () => {
    expect(energyCalibration({ ...input, phase: null })).toBeNull()
  })

  it('waits while targets set within the span settle', () => {
    expect(energyCalibration({ ...input, targetsSince: addDays(today, 1 - DAYS) })).toBeNull()
    expect(energyCalibration({ ...input, targetsSince: addDays(today, -DAYS) })).not.toBeNull()
  })

  it('needs enough weigh-ins spread over two weeks', () => {
    expect(energyCalibration({ ...input, weights: weights(0.05, 7) })).toBeNull()
    expect(energyCalibration({ ...input, weights: weights(0.05, 14) })).toBeNull()
    expect(energyCalibration({ ...input, weights: weights(0.05, 15) })).not.toBeNull()
  })
})
