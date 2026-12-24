import { domainConfig } from '../config.ts'
import type { Phase } from '../schemas/profile.ts'
import type { LocalDate } from '../schemas/row.ts'
import { type DailyWeight, targetRate, weeklyRate } from './body-weight.ts'
import { foodCheck } from './food-check.ts'
import { fullDays, type MealDay } from './full-days.ts'
import { addDays, type NutritionTotals } from './nutrition.ts'

const {
  days: DAYS,
  minWeighIns,
  minSpanDays,
  minLoggedDays,
  followKcal,
  stepKcal,
  roundKcal,
} = domainConfig.energyCalibration

const DAY_MS = 24 * 60 * 60 * 1000

interface CalibrationBase {
  // +1 when the weight needs to rise faster (or fall slower), -1 otherwise.
  direction: 1 | -1
  kgPerWeek: number
  pctPerWeek: number
  fullDays: number
}

export type EnergyCalibration =
  // Too few full days to tell the target from the eating.
  | (CalibrationBase & { kind: 'logMore'; minLoggedDays: number })
  // The intake fell short of the target in the needed direction: eat to the
  // target before changing it.
  | (CalibrationBase & { kind: 'followTarget'; averageKcal: number })
  | (CalibrationBase & { kind: 'change'; averageKcal: number; toKcal: number })

const dayNumber = (date: LocalDate) => Date.parse(`${date}T12:00:00.000Z`) / DAY_MS

// The least-squares slope of weight over days, in kg a day. Every weigh-in
// counts, so one heavy or light morning moves it less than a difference of
// two weekly averages would. A lift's pace (M9-01) reads the same slope of its
// estimated 1RM.
export function slopeKgPerDay(points: readonly DailyWeight[]): number {
  const pairs = points.map(({ localDate, weightKg }) => ({ x: dayNumber(localDate), y: weightKg }))
  const meanX = pairs.reduce((sum, { x }) => sum + x, 0) / pairs.length
  const meanY = pairs.reduce((sum, { y }) => sum + y, 0) / pairs.length
  const covariance = pairs.reduce((sum, { x, y }) => sum + (x - meanX) * (y - meanY), 0)
  const variance = pairs.reduce((sum, { x }) => sum + (x - meanX) ** 2, 0)
  return covariance / variance
}

/**
 * The weight trend of `points` (oldest first) a week, in kg and as a share of
 * their mean weight; null with fewer than `minWeighIns` weigh-ins or when they
 * span fewer than `minSpanDays` days. The plateau analysis (M5-05) reads the
 * same trend over a plateau's span.
 */
export function weightRate(
  points: readonly DailyWeight[],
): { kgPerWeek: number; pctPerWeek: number } | null {
  const first = points[0]
  const last = points.at(-1)
  if (first === undefined || last === undefined || points.length < minWeighIns) return null
  if (dayNumber(last.localDate) - dayNumber(first.localDate) < minSpanDays) return null
  const meanKg = points.reduce((sum, { weightKg }) => sum + weightKg, 0) / points.length
  const kgPerWeek = slopeKgPerDay(points) * 7
  return { kgPerWeek, pctPerWeek: (kgPerWeek / meanKg) * 100 }
}

/**
 * Whether the energy target should change (M4-11): when the weight trend of
 * the last three weeks is outside the phase's target rate, the full days of
 * food (`fullDays`) in the same span decide between asking for a fuller log,
 * asking to eat to the target, and suggesting a new target one step away.
 * Null when there is nothing to say: no phase, targets set too recently to
 * judge, too few weigh-ins, a trend on target, or a weekly rate (`weeklyRate`,
 * which the weight cards show) that does not agree with the trend, so the app
 * never says "on target" and "change the target" at once. `foodDays` are the `days`
 * days before today; `targetsSince` is the day the targets were last set.
 */
export function energyCalibration(input: {
  today: LocalDate
  weights: readonly DailyWeight[]
  foodDays: readonly (NutritionTotals & MealDay)[]
  kcalTarget: number
  phase: Phase | null
  targetsSince: LocalDate
}): EnergyCalibration | null {
  const { today, phase, kcalTarget } = input
  if (phase === null) return null
  const from = addDays(today, 1 - DAYS)
  if (input.targetsSince >= from) return null

  const rate = weightRate(
    input.weights.filter(({ localDate }) => localDate >= from && localDate <= today),
  )
  if (rate === null) return null
  const { kgPerWeek, pctPerWeek } = rate
  const { min, max } = targetRate(phase)
  const directionOf = (pct: number) => (pct < min ? 1 : pct > max ? -1 : null)
  const direction = directionOf(pctPerWeek)
  if (direction === null) return null
  const weekly = weeklyRate(input.weights)
  if (weekly !== null && directionOf(weekly.pctPerWeek) !== direction) return null

  const check = foodCheck(fullDays(input.foodDays).full, { proteinG: 0, kcal: kcalTarget })
  const base = { direction, kgPerWeek, pctPerWeek, fullDays: check.loggedDays } as const
  if (check.loggedDays < minLoggedDays) return { ...base, kind: 'logMore', minLoggedDays }

  const averageKcal = kcalTarget + check.kcalVsTarget
  if (direction * check.kcalVsTarget < -followKcal) {
    return { ...base, kind: 'followTarget', averageKcal }
  }
  // Already eating past the target in the needed direction and still off:
  // step from what was eaten, or the new target would ask for less change.
  const anchor =
    direction === 1 ? Math.max(kcalTarget, averageKcal) : Math.min(kcalTarget, averageKcal)
  const toKcal = Math.round((anchor + direction * stepKcal) / roundKcal) * roundKcal
  return { ...base, kind: 'change', averageKcal, toKcal }
}
