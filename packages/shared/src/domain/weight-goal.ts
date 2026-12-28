import { domainConfig } from '../config.ts'
import type { Phase } from '../schemas/profile.ts'
import type { LocalDate } from '../schemas/row.ts'
import type { WeightGoal } from '../schemas/weight-goal.ts'
import { type DailyWeight, daysBetween, weighInOverdue, weightTrend } from './body-weight.ts'
import { weightRate } from './energy-calibration.ts'
import { addDays } from './nutrition.ts'

const { rateDays, rateMinSpanDays, maxDaysAhead, suggestPct } = domainConfig.weightGoal

// When the goal is reached at the pace of the last four weeks, or why no month
// can be named. overdue: the last weigh-in is too old to speak of now.
// fewWeighIns: too few in those weeks, or too close together, for a pace.
// notCloser: the weight stands still or moves away from the goal. tooFar: more
// than a year off, where a pace of four weeks says nothing.
export type GoalArrival =
  // `month` is the first day of the month.
  { kind: 'month'; month: LocalDate } | { kind: 'overdue' | 'fewWeighIns' | 'notCloser' | 'tooFar' }

export type WeightGoalProgress =
  { kind: 'reached' } | { kind: 'left'; leftKg: number; arrival: GoalArrival }

/** The user's goal weight, or null without one: the live row changed last. */
export function latestWeightGoal(rows: readonly WeightGoal[]): WeightGoal | null {
  return rows
    .filter((row) => row.deletedAt === null)
    .reduce<WeightGoal | null>(
      (latest, row) => (latest === null || row.updatedAt > latest.updatedAt ? row : latest),
      null,
    )
}

/** Where the goal starts before one is entered: a whole number of kg, below the weight on a cut. */
export function suggestedGoalKg(averageKg: number, phase: Phase | null): number {
  const pct = phase === 'cut' ? -suggestPct : suggestPct
  return Math.round(averageKg * (1 + pct / 100))
}

function goalArrival(
  days: readonly DailyWeight[],
  last: LocalDate,
  toGoKg: number,
  today: LocalDate,
): GoalArrival {
  if (weighInOverdue(last, today)) return { kind: 'overdue' }
  const recent = days.filter(({ localDate }) => localDate > addDays(last, -rateDays))
  const rate = weightRate(recent)
  const first = recent[0]?.localDate ?? last
  if (rate === null || daysBetween(first, last) < rateMinSpanDays) return { kind: 'fewWeighIns' }
  const daysLeft = (toGoKg / rate.kgPerWeek) * 7
  if (daysLeft < 0 || rate.kgPerWeek === 0) return { kind: 'notCloser' }
  if (daysLeft > maxDaysAhead) return { kind: 'tooFar' }
  const reachedOn = addDays(last, Math.ceil(daysLeft))
  const day = reachedOn < today ? today : reachedOn
  return { kind: 'month', month: addDays(day, 1 - Number(day.slice(-2))) }
}

/**
 * How far the 7-day average is from the goal, to 0.1 kg, and the month it is
 * reached at the pace of the last four weeks (`weightRate`, a slope over every
 * weigh-in, since one week's change is mostly water). `days` are the daily
 * weights, oldest first; null without one. The goal never changes the weekly
 * target rate, which is the phase's.
 */
export function weightGoalProgress(
  goal: Pick<WeightGoal, 'goalKg' | 'startKg'>,
  days: readonly DailyWeight[],
  today: LocalDate,
): WeightGoalProgress | null {
  const latest = weightTrend(days).at(-1)
  if (latest === undefined) return null
  const direction = goal.goalKg < goal.startKg ? -1 : 1
  const toGoKg = goal.goalKg - latest.averageKg
  const leftKg = Math.round(toGoKg * direction * 10) / 10
  if (leftKg <= 0) return { kind: 'reached' }
  return { kind: 'left', leftKg, arrival: goalArrival(days, latest.localDate, toGoKg, today) }
}
