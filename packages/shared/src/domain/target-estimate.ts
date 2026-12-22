import { domainConfig } from '../config.ts'
import type { ActivityLevel, Phase, Profile, Sex } from '../schemas/profile.ts'

export interface EstimateInput {
  sex: Sex
  birthYear: number
  heightCm: number
  weightKg: number
  activityLevel: ActivityLevel
  phase: Phase
  // The calendar year on the user's device; the age is this less the birth year.
  year: number
  // When given, resting energy comes from lean mass (Katch-McArdle) instead of
  // height, age and sex (Mifflin-St Jeor).
  bodyFatPct: number | null
}

export interface TargetEstimate {
  restingKcal: number
  activityFactor: number
  phaseKcal: number
  kcal: number
  proteinG: number
  proteinGPerKg: number
}

const { activityFactors, phaseKcal, proteinGPerKg } = domainConfig.estimate
const { kcalStep, proteinStepG } = domainConfig.targets

const roundTo = (value: number, step: number) => Math.round(value / step) * step

// Resting energy by Mifflin-St Jeor, in kcal a day.
export function restingEnergyKcal(
  input: Pick<EstimateInput, 'sex' | 'heightCm' | 'weightKg'> & { ageYears: number },
): number {
  const base = 10 * input.weightKg + 6.25 * input.heightCm - 5 * input.ageYears
  return base + (input.sex === 'male' ? 5 : -161)
}

// Resting energy by Katch-McArdle, in kcal a day: 370 + 21.6 × fat-free mass
// in kg (McArdle, Katch and Katch, Exercise Physiology). It needs a body fat
// reading but no height, age or sex.
export function leanMassRestingKcal(weightKg: number, bodyFatPct: number): number {
  return 370 + 21.6 * weightKg * (1 - bodyFatPct / 100)
}

// Daily targets from the calculator's answers: resting energy times the
// activity factor plus the phase's change, and protein per kg of body weight.
// Both are rounded to the targets sheet's steps, so a tap on a stepper moves
// from the estimate by exactly one step. The parts are returned so the sheet
// can show how the energy figure was reached.
export function estimateTargets(input: EstimateInput): TargetEstimate {
  const restingKcal = Math.round(
    input.bodyFatPct === null
      ? restingEnergyKcal({ ...input, ageYears: input.year - input.birthYear })
      : leanMassRestingKcal(input.weightKg, input.bodyFatPct),
  )
  const activityFactor = activityFactors[input.activityLevel]
  const change = phaseKcal[input.phase]
  return {
    restingKcal,
    activityFactor,
    phaseKcal: change,
    kcal: roundTo(restingKcal * activityFactor + change, kcalStep),
    proteinG: roundTo(input.weightKg * proteinGPerKg[input.phase], proteinStepG),
    proteinGPerKg: proteinGPerKg[input.phase],
  }
}

// The energy target from a measured maintenance energy (M9-04) instead of the
// formula: maintenance plus the phase's change, rounded to the targets
// sheet's step like the formula's result.
export function targetFromMaintenance(maintenanceKcal: number, phase: Phase): number {
  return roundTo(maintenanceKcal + phaseKcal[phase], kcalStep)
}

// The protein target in grams for a day. A g/kg target is multiplied by the
// latest weigh-in and rounded to the gram; it is null without a weigh-in.
export function dailyProteinG(
  target: Pick<Profile, 'proteinMode' | 'proteinValue'>,
  weightKg: number | undefined,
): number | null {
  if (target.proteinMode === 'fixed') return target.proteinValue
  return weightKg === undefined ? null : Math.round(target.proteinValue * weightKg)
}
