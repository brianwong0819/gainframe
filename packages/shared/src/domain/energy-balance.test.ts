import { describe, expect, it } from 'vitest'

import { domainConfig } from '../config.ts'
import { energyBalance } from './energy-balance.ts'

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
