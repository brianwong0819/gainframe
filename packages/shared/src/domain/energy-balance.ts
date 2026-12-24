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

/** What the day card says beside energy eaten / target, always with a whole, positive figure. */
export type EnergyVerdict =
  /** Today, before the target: what is still to eat, or in a cut what may still be eaten. */
  | { status: 'toEat' | 'mayEat'; kcal: number }
  /** Above maintenance in a bulk, where that is the aim. */
  | { status: 'surplus'; kcal: number }
  | { status: 'belowMaintenance' | 'aboveMaintenance'; kcal: number }
  | { status: 'atMaintenance' }

// Until today's target is reached the answer is what is left to it; a balance
// against maintenance means something only once the target is reached or the
// day is over (`past`). An earlier day with nothing logged was not a day of
// fasting, so nothing is said about it, nor about maintenance without a phase.
export function energyVerdict(
  eatenKcal: number,
  targetKcal: number,
  phase: Phase | null,
  past: boolean,
): EnergyVerdict | null {
  // Whole figures first, so that the line adds up with eaten / target beside it.
  const eaten = Math.round(eatenKcal)
  const left = Math.round(targetKcal) - eaten
  if (!past && left > 0) return { status: phase === 'cut' ? 'mayEat' : 'toEat', kcal: left }
  const balance = energyBalance(eaten, Math.round(targetKcal), phase)
  if (balance === null || eaten === 0) return null
  const { balanceKcal } = balance
  if (balanceKcal === 0) return { status: 'atMaintenance' }
  if (balanceKcal < 0) return { status: 'belowMaintenance', kcal: -balanceKcal }
  return { status: phase === 'bulk' ? 'surplus' : 'aboveMaintenance', kcal: balanceKcal }
}
