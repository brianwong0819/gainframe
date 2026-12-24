import { describe, expect, it } from 'vitest'

import { domainConfig } from '../config.ts'
import { energyBalance, energyVerdict } from './energy-balance.ts'

const { phaseKcal } = domainConfig.estimate

describe('energyBalance', () => {
  it('reads maintenance back from a bulking target', () => {
    expect(energyBalance(1980, 2850, 'bulk')).toEqual({
      maintenanceKcal: 2850 - phaseKcal.bulk,
      balanceKcal: 1980 - (2850 - phaseKcal.bulk),
      plannedKcal: phaseKcal.bulk,
    })
  })

  it('gives a surplus once intake passes maintenance', () => {
    const balance = energyBalance(2700, 2850, 'bulk')
    expect(balance?.balanceKcal).toBe(2700 - 2850 + phaseKcal.bulk)
    expect(balance?.balanceKcal).toBeGreaterThan(0)
  })

  it('puts maintenance at the target when maintaining', () => {
    expect(energyBalance(2000, 2400, 'maintain')).toEqual({
      maintenanceKcal: 2400,
      balanceKcal: -400,
      plannedKcal: 0,
    })
  })

  it('puts maintenance above the target in a cut', () => {
    const balance = energyBalance(2000, 2000, 'cut')
    expect(balance?.maintenanceKcal).toBe(2000 - phaseKcal.cut)
    expect(balance?.balanceKcal).toBe(phaseKcal.cut)
  })

  it('has no balance without a phase', () => {
    expect(energyBalance(2000, 2400, null)).toBeNull()
  })
})

describe('energyVerdict', () => {
  // Targets of 2,800 to bulk, 2,500 to maintain and 2,100 to cut all put
  // maintenance at 2,500 kcal.
  const cases = [
    // Today: what is left until the target is reached, then the balance.
    ['bulk', 1990, false, { status: 'toEat', kcal: 810 }],
    ['bulk', 2500, false, { status: 'toEat', kcal: 300 }],
    ['bulk', 2600, false, { status: 'toEat', kcal: 200 }],
    ['bulk', 2800, false, { status: 'surplus', kcal: 300 }],
    ['bulk', 3000, false, { status: 'surplus', kcal: 500 }],
    ['maintain', 0, false, { status: 'toEat', kcal: 2500 }],
    ['maintain', 2500, false, { status: 'atMaintenance' }],
    ['maintain', 2620, false, { status: 'aboveMaintenance', kcal: 120 }],
    ['cut', 1500, false, { status: 'mayEat', kcal: 600 }],
    ['cut', 2100, false, { status: 'belowMaintenance', kcal: 400 }],
    ['cut', 2300, false, { status: 'belowMaintenance', kcal: 200 }],
    ['cut', 2500, false, { status: 'atMaintenance' }],
    ['cut', 2700, false, { status: 'aboveMaintenance', kcal: 200 }],
    // A day that is over: always the balance.
    ['bulk', 1990, true, { status: 'belowMaintenance', kcal: 510 }],
    ['bulk', 2500, true, { status: 'atMaintenance' }],
    ['bulk', 2600, true, { status: 'surplus', kcal: 100 }],
    ['bulk', 2800, true, { status: 'surplus', kcal: 300 }],
    ['maintain', 2300, true, { status: 'belowMaintenance', kcal: 200 }],
    ['maintain', 2620, true, { status: 'aboveMaintenance', kcal: 120 }],
    ['cut', 1500, true, { status: 'belowMaintenance', kcal: 1000 }],
    ['cut', 2700, true, { status: 'aboveMaintenance', kcal: 200 }],
  ] as const

  it.each(cases)('in a %s at %d kcal, day over: %s', (phase, eaten, past, expected) => {
    const target = 2500 + phaseKcal[phase]
    expect(energyVerdict(eaten, target, phase, past)).toEqual(expected)
  })

  it('says what is left without a phase, and nothing about maintenance', () => {
    expect(energyVerdict(2000, 2400, null, false)).toEqual({ status: 'toEat', kcal: 400 })
    expect(energyVerdict(2400, 2400, null, false)).toBeNull()
    expect(energyVerdict(2000, 2400, null, true)).toBeNull()
  })

  it('says nothing about an earlier day without food', () => {
    expect(energyVerdict(0, 2800, 'bulk', true)).toBeNull()
  })

  it('adds up with the rounded figure eaten', () => {
    expect(energyVerdict(1989.6, 2800, 'bulk', false)).toEqual({ status: 'toEat', kcal: 810 })
    expect(energyVerdict(2799.7, 2800, 'bulk', false)).toEqual({ status: 'surplus', kcal: 300 })
  })
})
