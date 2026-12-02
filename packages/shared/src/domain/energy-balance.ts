import { domainConfig } from '../config.ts'
import type { Phase } from '../schemas/profile.ts'

export interface EnergyBalance {
  /** The energy target less the phase's planned change. */
  maintenanceKcal: number
  /** Energy eaten less maintenance: positive is a surplus, negative a deficit. */
  balanceKcal: number
  /** The phase's planned change from maintenance (`domainConfig.estimate.phaseKcal`). */
  plannedKcal: number
}

// The day's energy surplus for Today's gauge (M4-03). Maintenance is read back
// from the energy target, which the calculator built as maintenance plus the
// phase's change, so a target the user or M4-11 adjusted moves maintenance
// with it and no separate figure has to be kept. Without a phase there is no
// planned change to read back, and so no balance.
export function energyBalance(
  eatenKcal: number,
  targetKcal: number,
  phase: Phase | null,
): EnergyBalance | null {
  if (phase === null) return null
  const plannedKcal = domainConfig.estimate.phaseKcal[phase]
  const maintenanceKcal = targetKcal - plannedKcal
  return { maintenanceKcal, balanceKcal: eatenKcal - maintenanceKcal, plannedKcal }
}
