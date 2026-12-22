import { describe, expect, it } from 'vitest'

import {
  dailyProteinG,
  estimateTargets,
  type EstimateInput,
  leanMassRestingKcal,
  restingEnergyKcal,
  targetFromMaintenance,
} from './target-estimate.ts'

const lifter: EstimateInput = {
  sex: 'male',
  birthYear: 2001,
  heightCm: 175,
  weightKg: 62,
  activityLevel: 'moderate',
  phase: 'bulk',
  year: 2026,
  bodyFatPct: null,
}

describe('restingEnergyKcal', () => {
  // Mifflin et al. 1990: 10 × kg + 6.25 × cm − 5 × years, +5 for men, −161 for women.
  it('follows Mifflin-St Jeor for men and women', () => {
    const body = { heightCm: 175, weightKg: 62, ageYears: 25 }
    expect(restingEnergyKcal({ ...body, sex: 'male' })).toBe(1593.75)
    expect(restingEnergyKcal({ ...body, sex: 'female' })).toBe(1427.75)
  })
})

describe('leanMassRestingKcal', () => {
  // Katch-McArdle: 370 + 21.6 × fat-free mass in kg.
  it('follows Katch-McArdle', () => {
    expect(leanMassRestingKcal(80, 20)).toBeCloseTo(1752.4)
    expect(leanMassRestingKcal(80, 0)).toBeCloseTo(2098)
  })
})

describe('estimateTargets', () => {
  it('adds the bulk surplus to resting energy times the activity factor', () => {
    // 1,594 × 1.55 + 300 = 2,770.7, to the nearest 50 kcal; 62 kg × 2.0 g = 124 g, to the nearest 5 g.
    expect(estimateTargets(lifter)).toEqual({
      restingKcal: 1594,
      activityFactor: 1.55,
      phaseKcal: 300,
      kcal: 2750,
      proteinG: 125,
      proteinGPerKg: 2,
    })
  })

  it('takes energy down and protein up in a cut', () => {
    const cut = estimateTargets({ ...lifter, phase: 'cut' })
    expect(cut.kcal).toBe(2050)
    expect(cut.proteinG).toBe(135)
    expect(cut.proteinGPerKg).toBe(2.2)
  })

  it('uses lean mass instead of height and age when body fat is given', () => {
    // 62 kg at 12% body fat: 54.56 kg lean; 370 + 21.6 × 54.56 = 1,548.5;
    // 1,548 × 1.55 + 300 = 2,699.4, to the nearest 50 kcal.
    const lean = estimateTargets({ ...lifter, bodyFatPct: 12 })
    expect(lean.restingKcal).toBe(1548)
    expect(lean.kcal).toBe(2700)
    // Age plays no part in it.
    expect(estimateTargets({ ...lifter, bodyFatPct: 12, birthYear: 1960 })).toEqual(lean)
  })

  it('counts the age from the birth year', () => {
    const older = estimateTargets({ ...lifter, birthYear: 1986 })
    expect(older.restingKcal).toBe(1594 - 5 * 15)
  })
})

describe('targetFromMaintenance', () => {
  it("adds the phase's change to maintenance, to the sheet's step", () => {
    expect(targetFromMaintenance(2215, 'bulk')).toBe(2500)
    expect(targetFromMaintenance(2215, 'maintain')).toBe(2200)
    expect(targetFromMaintenance(2215, 'cut')).toBe(1800)
  })
})

describe('dailyProteinG', () => {
  it('keeps a fixed target whatever the weight', () => {
    expect(dailyProteinG({ proteinMode: 'fixed', proteinValue: 140 }, 80)).toBe(140)
    expect(dailyProteinG({ proteinMode: 'fixed', proteinValue: 140 }, undefined)).toBe(140)
  })

  it('multiplies a g/kg target by the latest weight, to the gram', () => {
    expect(dailyProteinG({ proteinMode: 'perKg', proteinValue: 2 }, 70.4)).toBe(141)
    expect(dailyProteinG({ proteinMode: 'perKg', proteinValue: 1.8 }, 62.5)).toBe(113)
  })

  it('has no g/kg target before the first weigh-in', () => {
    expect(dailyProteinG({ proteinMode: 'perKg', proteinValue: 2 }, undefined)).toBeNull()
  })
})
