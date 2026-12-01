import { domainConfig } from '../config.ts'
import type { Equipment } from '../schemas/exercise.ts'
import type { WeightStep } from '../schemas/weight-step.ts'
import type { WeightUnit } from '../schemas/workout.ts'

// The user's own steps, by unit and equipment; a missing entry uses the default.
export type CustomWeightSteps = Record<WeightUnit, Partial<Record<Equipment, number>>>

export const NO_CUSTOM_STEPS: CustomWeightSteps = { kg: {}, lb: {} }

type StepRow = Pick<WeightStep, 'equipment' | 'weightUnit' | 'step' | 'updatedAt' | 'deletedAt'>

// The step that applies to each equipment and unit: the most recently updated
// live row. Two devices that set a step before their first sync can each
// create a row for the same pair; the latest change wins, as for any row.
export function latestWeightSteps(rows: readonly StepRow[]): CustomWeightSteps {
  const latest = new Map<string, StepRow>()
  for (const row of rows) {
    if (row.deletedAt !== null) continue
    const key = `${row.weightUnit}:${row.equipment}`
    const other = latest.get(key)
    if (other === undefined || row.updatedAt > other.updatedAt) latest.set(key, row)
  }
  const steps: CustomWeightSteps = { kg: {}, lb: {} }
  for (const row of latest.values()) steps[row.weightUnit][row.equipment] = row.step
  return steps
}

// One tap of the weight stepper for this equipment in this unit: the user's
// step, else the default.
export function weightStepFor(
  equipment: Equipment,
  unit: WeightUnit,
  custom: CustomWeightSteps = NO_CUSTOM_STEPS,
): number {
  const defaults = unit === 'kg' ? domainConfig.weightStepKg : domainConfig.weightStepLb
  return custom[unit][equipment] ?? defaults[equipment]
}

// The next or previous step on the ladder of common steps, for the setting's
// stepper. A typed value between two rungs moves to the nearer rung in that
// direction; the ends of the ladder stay put.
export function nextStepChoice(step: number, unit: WeightUnit, direction: -1 | 1): number {
  const ladder = domainConfig.weightStepChoices[unit]
  const next =
    direction === 1
      ? ladder.find((choice) => choice > step + 1e-9)
      : ladder.findLast((choice) => choice < step - 1e-9)
  return next ?? step
}
