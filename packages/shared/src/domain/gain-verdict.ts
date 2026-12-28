import { domainConfig } from '../config.ts'
import type { BodyMeasurement, BodySite } from '../schemas/body-measurement.ts'
import type { LocalDate } from '../schemas/row.ts'
import { measurementHistory } from './body-measurements.ts'
import { type DailyWeight, daysBetween } from './body-weight.ts'
import { type FactUse, type LearnedFact, learning } from './learned-facts.ts'
import { addDays } from './nutrition.ts'

const config = domainConfig.gainVerdict

export type GainVerdict =
  // The arms or the chest grew, and the waist far less than without training.
  | 'muscle'
  // The waist grew about as much as it does without training.
  | 'waist'
  // Between the two, or nothing grew by more than the tape can tell.
  | 'unclear'
  // Too little weight was gained to tell the two apart.
  | 'smallGain'
  // The weight fell, so there is no gain to tell apart.
  | 'loss'

export interface GainReading {
  verdict: GainVerdict
  weightKg: number
  waistCm: number
  // The mean of the arms measured on both days; null when neither was.
  armCm: number | null
  chestCm: number | null
  // What the waist would gain with this weight in a man who does not train.
  untrainedWaistCm: number
}

const round1 = (value: number) => Math.round(value * 10) / 10
const mean = (values: readonly number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length

function verdictOf({
  weightKg,
  waistCm,
  armCm,
  chestCm,
  untrainedWaistCm,
}: Omit<GainReading, 'verdict'>): GainVerdict {
  if (weightKg <= -config.lossKg) return 'loss'
  if (weightKg < config.minGainKg) return 'smallGain'
  const waistShare = waistCm / untrainedWaistCm
  if (waistShare >= config.waistShare) return 'waist'
  const grew = (armCm ?? 0) >= config.armGrewCm || (chestCm ?? 0) >= config.chestGrewCm
  return grew && waistShare <= config.muscleShare ? 'muscle' : 'unclear'
}

/**
 * Whether the weight gained is likely muscle (M9-11): the change of the arms,
 * the chest and the waist between the first and the last measuring day of the
 * last `days` days, beside the change of the average weight around those two
 * days. A measuring day counts with the waist, an arm or the chest, and at
 * least `minWeighIns` weigh-ins within `weighInDays` days of it; the two days
 * must be `minSpanDays` apart. The waist is compared with what the same weight
 * adds to it without training. A tape is not a body fat measurement, so the
 * verdict is a likelihood, and the user's words say so.
 */
export function gainVerdict(input: {
  today: LocalDate
  measurements: readonly BodyMeasurement[]
  // One weight per day (`dailyWeights`).
  weights: readonly DailyWeight[]
}): LearnedFact<GainReading> {
  const uses: FactUse[] = ['weightVerdict']
  const { today, weights } = input
  const start = addDays(today, 1 - config.days)
  const bySite = new Map<BodySite, Map<LocalDate, number>>(
    measurementHistory(input.measurements).map(({ site, points }) => [
      site,
      new Map(points.map(({ localDate, valueCm }) => [localDate, valueCm])),
    ]),
  )
  const valueOn = (site: BodySite, day: LocalDate) => bySite.get(site)?.get(day)
  const averageKg = (day: LocalDate) => {
    const near = weights.filter(
      ({ localDate }) => Math.abs(daysBetween(localDate, day)) <= config.weighInDays,
    )
    return near.length < config.minWeighIns ? null : mean(near.map(({ weightKg }) => weightKg))
  }
  const days = [...(bySite.get('waist')?.keys() ?? [])].flatMap((day) => {
    const kg = averageKg(day)
    const grows = config.growthSites.filter((site) => valueOn(site, day) !== undefined)
    return day < start || day > today || kg === null || grows.length === 0
      ? []
      : [{ day, kg, grows }]
  })

  // The latest day that an early enough one can be compared with: a newer day
  // on which another place was measured does not take the verdict away.
  const pair = days
    .toReversed()
    .flatMap((last) => {
      const first = days.find(({ grows }) => grows.some((site) => last.grows.includes(site)))
      return first !== undefined && daysBetween(first.day, last.day) >= config.minSpanDays
        ? [{ first, last }]
        : []
    })
    .at(0)
  if (pair === undefined) {
    const earliest = days[0]
    if (earliest === undefined) {
      return learning(uses, { unit: 'measureDays', have: 0, need: 2 })
    }
    // Until enough weeks have passed, measuring again would not help.
    const weeks = Math.floor(daysBetween(earliest.day, today) / 7)
    const need = config.minSpanDays / 7
    return weeks < need
      ? learning(uses, { unit: 'measureWeeks', have: weeks, need })
      : learning(uses, { unit: 'measureDays', have: 1, need: 2 })
  }
  const { first, last } = pair

  const change = (site: BodySite) => {
    const from = valueOn(site, first.day)
    const to = valueOn(site, last.day)
    return from === undefined || to === undefined ? null : to - from
  }
  const arms = [change('leftArm'), change('rightArm')].filter((cm) => cm !== null)
  const chest = change('chest')
  const weightKg = round1(last.kg - first.kg)
  const figures = {
    weightKg,
    waistCm: round1(change('waist') ?? 0),
    armCm: arms.length === 0 ? null : round1(mean(arms)),
    chestCm: chest === null ? null : round1(chest),
    untrainedWaistCm: round1(weightKg * config.untrainedWaistCmPerKg),
  }
  return {
    status: 'known',
    uses,
    basis: {
      unit: 'measureDays',
      count: days.filter(({ day }) => day >= first.day && day <= last.day).length,
      from: first.day,
      to: last.day,
    },
    value: { verdict: verdictOf(figures), ...figures },
    action: null,
  }
}

/**
 * The gain verdict that is new on `weekEnd` (M5-10): its last measuring day is
 * a later one than could be judged by on `toldBy`, the last day of the latest
 * report before. Null when it is not, so the weekly report does not repeat a
 * verdict until the next measuring day. Weigh-ins after either day do not
 * count for it.
 */
export function newGainReading(input: {
  weekEnd: LocalDate
  toldBy: LocalDate
  measurements: readonly BodyMeasurement[]
  weights: readonly DailyWeight[]
}): { value: GainReading; from: LocalDate; to: LocalDate } | null {
  const readOn = (today: LocalDate) =>
    gainVerdict({
      today,
      measurements: input.measurements,
      weights: input.weights.filter(({ localDate }) => localDate <= today),
    })
  const now = readOn(input.weekEnd)
  if (now.status === 'learning') return null
  const before = readOn(input.toldBy)
  if (before.status === 'known' && before.basis.to >= now.basis.to) return null
  return { value: now.value, from: now.basis.from, to: now.basis.to }
}
