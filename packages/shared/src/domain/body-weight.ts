import { domainConfig } from '../config.ts'
import type { BodyMetric } from '../schemas/body-metric.ts'
import type { Phase } from '../schemas/profile.ts'
import type { LocalDate } from '../schemas/row.ts'
import { addDays } from './nutrition.ts'

const DAY_MS = 24 * 60 * 60 * 1000
const {
  trendMinWeighIns,
  averageMinWeighIns,
  currentForDays,
  targetRatePct,
  targetRangeWeeks,
  farFromAveragePct,
  wrongWayPct,
} = domainConfig.bodyWeight

type WeighInRow = Pick<BodyMetric, 'localDate' | 'measuredAt' | 'weightKg'>

export interface DailyWeight {
  localDate: LocalDate
  weightKg: number
}

export interface TrendPoint extends DailyWeight {
  // The average of the weigh-ins of the seven days ending on this one.
  averageKg: number
  // Whether those days hold enough weigh-ins to call it an average.
  isAverage: boolean
}

export interface WeeklyRate {
  kgPerWeek: number
  // Of the previous week's average.
  pctPerWeek: number
}

export type RateStatus =
  | 'onTarget'
  | 'tooSlow'
  | 'tooFast'
  | 'offTarget'
  // The weight moves against the phase: down while gaining, up while cutting.
  | 'losing'
  | 'gaining'

export interface RangePoint {
  localDate: LocalDate
  lowKg: number
  highKg: number
}

export interface WeekAverage {
  from: LocalDate
  to: LocalDate
  averageKg: number
  // Against the seven days before; null when they have no weigh-in.
  changeKg: number | null
}

export interface CompositionChange {
  from: LocalDate
  to: LocalDate
  weightKg: number
  leanKg: number
  fatKg: number
}

// Whole days from `from` to `to`; both are local dates, so the arithmetic is
// done at UTC noon and no time zone or daylight-saving shift can move a day.
export function daysBetween(from: LocalDate, to: LocalDate): number {
  return Math.round(
    (Date.parse(`${to}T12:00:00.000Z`) - Date.parse(`${from}T12:00:00.000Z`)) / DAY_MS,
  )
}

const mean = (values: readonly number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length

// One weight per day, oldest first: the day's last weigh-in, so a second
// weigh-in that corrects the first replaces it.
export function dailyWeights(rows: readonly WeighInRow[]): DailyWeight[] {
  const byDay = new Map<LocalDate, WeighInRow>()
  for (const row of rows) {
    const kept = byDay.get(row.localDate)
    if (kept === undefined || Date.parse(row.measuredAt) >= Date.parse(kept.measuredAt)) {
      byDay.set(row.localDate, row)
    }
  }
  return [...byDay.values()]
    .map(({ localDate, weightKg }) => ({ localDate, weightKg }))
    .toSorted((a, b) => a.localDate.localeCompare(b.localDate))
}

// Each day's weight with its seven-day average, `days` oldest first. Days
// without a weigh-in are left out of the average rather than filled in. The
// week's first weigh-in only moves forward from one day to the next, so a long
// log is walked once.
export function weightTrend(days: readonly DailyWeight[]): TrendPoint[] {
  let first = 0
  return days.map((day, index) => {
    const from = addDays(day.localDate, -6)
    while ((days[first]?.localDate ?? from) < from) first += 1
    const week = days.slice(first, index + 1)
    return {
      ...day,
      averageKg: mean(week.map(({ weightKg }) => weightKg)),
      isAverage: week.length >= averageMinWeighIns,
    }
  })
}

// Whether the last weigh-in is too old for the weekly rate, which counts back
// from it, to say how the weight is going today.
export function weighInOverdue(last: LocalDate, today: LocalDate): boolean {
  return daysBetween(last, today) > currentForDays
}

// How many more weigh-ins the trend needs before it is shown.
export function weighInsNeeded(days: readonly DailyWeight[]): number {
  return Math.max(0, trendMinWeighIns - days.length)
}

// The average a weight for `localDate` is far from, as one mistyped digit is,
// or null when the weight is plausible or there is nothing to compare it with.
// The average is that of the nearest other day with a weigh-in, the one before
// on a tie, and the limit grows with the days between. The day's own weight is
// left out, so a correction is judged by the days around it.
export function farFromAverage(
  days: readonly DailyWeight[],
  { localDate, weightKg }: DailyWeight,
): TrendPoint | null {
  const others = weightTrend(days.filter((day) => day.localDate !== localDate))
  const before = others.findLast((day) => day.localDate < localDate)
  const after = others.find((day) => day.localDate > localDate)
  const gap = (point: TrendPoint | undefined) =>
    point === undefined ? Infinity : Math.abs(daysBetween(point.localDate, localDate))
  const near = gap(after) < gap(before) ? after : before
  if (near === undefined) return null
  const limitPct = farFromAveragePct.base + (farFromAveragePct.perWeek * gap(near)) / 7
  return Math.abs(weightKg / near.averageKg - 1) * 100 > limitPct ? near : null
}

// The change from the average of the seven days before the last weigh-in's
// week to the average of that week. Null until the trend is shown or when the
// earlier week has no weigh-in.
export function weeklyRate(days: readonly DailyWeight[]): WeeklyRate | null {
  const last = days.at(-1)
  if (last === undefined || weighInsNeeded(days) > 0) return null
  const inWeek = (weeksBack: number) =>
    days
      .filter(({ localDate }) => {
        const back = daysBetween(localDate, last.localDate)
        return back >= weeksBack * 7 && back < (weeksBack + 1) * 7
      })
      .map(({ weightKg }) => weightKg)
  const previous = inWeek(1)
  if (previous.length === 0) return null
  const before = mean(previous)
  const kgPerWeek = mean(inWeek(0)) - before
  return { kgPerWeek, pctPerWeek: (kgPerWeek / before) * 100 }
}

// The averages of the last `count` seven-day spans, newest first, each ending
// a whole number of weeks before the last weigh-in, so the newest span is the
// one the weekly rate reads. A span without a weigh-in is left out.
export function weeklyAverages(days: readonly DailyWeight[], count: number): WeekAverage[] {
  const last = days.at(-1)
  if (last === undefined) return []
  const spanAverage = (weeksBack: number) => {
    const inSpan = days.filter(({ localDate }) => {
      const back = daysBetween(localDate, last.localDate)
      return back >= weeksBack * 7 && back < (weeksBack + 1) * 7
    })
    return inSpan.length === 0 ? null : mean(inSpan.map(({ weightKg }) => weightKg))
  }
  const firstDate = days[0]?.localDate ?? last.localDate
  const spans = Math.floor(daysBetween(firstDate, last.localDate) / 7) + 1
  return Array.from({ length: Math.min(count, spans) }, (_, weeksBack) => weeksBack).flatMap(
    (weeksBack) => {
      const averageKg = spanAverage(weeksBack)
      if (averageKg === null) return []
      const before = spanAverage(weeksBack + 1)
      const to = addDays(last.localDate, -7 * weeksBack)
      return [
        {
          from: addDays(to, -6),
          to,
          averageKg,
          changeKg: before === null ? null : averageKg - before,
        },
      ]
    },
  )
}

// The target rate for the user's phase; a profile without one is gaining,
// which is what the app is for.
export function targetRate(phase: Phase | null): { min: number; max: number } {
  return targetRatePct[phase ?? 'bulk']
}

// Whether the weekly rate is in the phase's target range. Slow and fast are
// in the phase's direction: a cut losing less than its minimum is too slow, and
// one whose weight clearly rises (`wrongWayPct`) is gaining, not slow.
// Maintaining has no direction, so outside its range is just off target.
export function rateStatus(pctPerWeek: number, phase: Phase | null): RateStatus {
  const { min, max } = targetRate(phase)
  if (pctPerWeek >= min && pctPerWeek <= max) return 'onTarget'
  if (phase === 'maintain') return 'offTarget'
  if (phase === 'cut') {
    if (pctPerWeek < min) return 'tooFast'
    return pctPerWeek > wrongWayPct ? 'gaining' : 'tooSlow'
  }
  if (pctPerWeek > max) return 'tooFast'
  return pctPerWeek < -wrongWayPct ? 'losing' : 'tooSlow'
}

// The target range drawn on the weight chart, over the last weeks of `points`
// only: a wedge from the average at their start to where the phase's minimum
// and maximum rates put it on the latest weigh-in's day. A range from the first
// day of a long log would outgrow the weights and set the chart's scale, and
// would judge weeks of an earlier phase by today's. Empty when those weeks have
// one weigh-in.
export function targetRange(points: readonly TrendPoint[], phase: Phase | null): RangePoint[] {
  const latest = points.at(-1)
  if (latest === undefined) return []
  const from = addDays(latest.localDate, -7 * targetRangeWeeks)
  const start = points.find(({ localDate }) => localDate >= from) ?? latest
  if (start === latest) return []
  const { min, max } = targetRate(phase)
  const weeks = daysBetween(start.localDate, latest.localDate) / 7
  return [
    { localDate: start.localDate, lowKg: start.averageKg, highKg: start.averageKg },
    {
      localDate: latest.localDate,
      lowKg: start.averageKg * (1 + (min / 100) * weeks),
      highKg: start.averageKg * (1 + (max / 100) * weeks),
    },
  ]
}

type ScanRow = Pick<
  BodyMetric,
  'localDate' | 'measuredAt' | 'weightKg' | 'bodyFatPct' | 'fatMassKg'
>

// The fat mass a measurement states, or derives from its body fat %; null for
// a weight-only weigh-in.
function fatMass(row: ScanRow): number | null {
  if (row.fatMassKg !== null) return row.fatMassKg
  return row.bodyFatPct === null ? null : (row.weightKg * row.bodyFatPct) / 100
}

// The change in weight, fat-free mass and fat mass from the first to the
// latest measurement with body composition; null with fewer than two. Home
// bioimpedance cannot support a daily trend, so only scans are compared.
export function compositionChange(rows: readonly ScanRow[]): CompositionChange | null {
  const scans = rows
    .flatMap((row) => {
      const fatKg = fatMass(row)
      return fatKg === null ? [] : [{ row, fatKg }]
    })
    .toSorted((a, b) => Date.parse(a.row.measuredAt) - Date.parse(b.row.measuredAt))
  const first = scans.at(0)
  const latest = scans.at(-1)
  if (first === undefined || latest === undefined || scans.length < 2) return null
  const lean = ({ row, fatKg }: { row: ScanRow; fatKg: number }) => row.weightKg - fatKg
  return {
    from: first.row.localDate,
    to: latest.row.localDate,
    weightKg: latest.row.weightKg - first.row.weightKg,
    leanKg: lean(latest) - lean(first),
    fatKg: latest.fatKg - first.fatKg,
  }
}
