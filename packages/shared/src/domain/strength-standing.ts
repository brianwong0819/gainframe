import { builtInId } from '../built-in-exercises.ts'
import { domainConfig } from '../config.ts'
import type { BodyMetric } from '../schemas/body-metric.ts'
import type { Profile, Sex } from '../schemas/profile.ts'
import type { LocalDate } from '../schemas/row.ts'
import type { WeightUnit, Workout, WorkoutSet } from '../schemas/workout.ts'
import { strengthNorms } from '../strength-norms.ts'
import { dailyWeights, daysBetween } from './body-weight.ts'
import { displayWeight, displayWeightUp } from './weight-unit.ts'
import { type StrengthPoint, strengthHistory } from './workout-summary.ts'

export type StandingLift = keyof typeof strengthNorms.cells.male

// The exercises a powerlifting meet has a lift for (ADR-0006). A meet allows
// both deadlift stances, so the data holds both.
const liftOf: Readonly<Record<string, StandingLift>> = {
  [builtInId(43)]: 'squat',
  [builtInId(1)]: 'bench',
  [builtInId(11)]: 'deadlift',
  [builtInId(130)]: 'deadlift',
}

/** The exercises with norms, in the order of a meet. */
export const standingExerciseIds: readonly string[] = Object.keys(liftOf)

// The lift an exercise is compared as; null for every other exercise.
export function standingLift(exerciseId: string): StandingLift | null {
  return liftOf[exerciseId] ?? null
}

// The lifters the user is compared with.
export interface StandingGroup {
  sex: Sex
  ageFrom: number
  ageTo: number
  // The body-weight band, above `overKg` up to `toKg`; null for an open end.
  overKg: number | null
  toKg: number | null
  lifters: number
}

export interface LiftPercentile {
  // The share of the group, in %, that lifts less for its body weight. At an
  // end of the table it is that end, and `beyond` says the lift lies past it.
  percentile: number
  beyond: 'below' | 'above' | null
  // The table's next percentile up and the one-rep max that reaches it at this
  // body weight; null past the top.
  next: { percentile: number; e1rmKg: number } | null
  group: StandingGroup
}

/** Where a one-rep max sits in the norms table; null for an age it does not cover. */
export function liftPercentile(input: {
  lift: StandingLift
  sex: Sex
  age: number
  bodyWeightKg: number
  e1rmKg: number
}): LiftPercentile | null {
  const { sex, age, bodyWeightKg } = input
  const ages = strengthNorms.cells[sex][input.lift].find(({ from, to }) => age >= from && age <= to)
  if (ages === undefined) return null
  const index = ages.bands.findIndex(({ toKg }) => toKg === null || bodyWeightKg <= toKg)
  const band = ages.bands[index]
  if (band === undefined) return null
  const group = {
    sex,
    ageFrom: ages.from,
    ageTo: ages.to,
    overKg: ages.bands[index - 1]?.toKg ?? null,
    toKg: band.toKg,
    lifters: band.lifters,
  }
  // The table holds hundredths of body weight.
  const value = (input.e1rmKg / bodyWeightKg) * 100
  const nextIndex = band.pct.findIndex((breakpoint) => breakpoint > value)
  const [nextValue, nextPercentile] = [band.pct[nextIndex], strengthNorms.percentiles[nextIndex]]
  const next =
    nextValue === undefined || nextPercentile === undefined
      ? null
      : { percentile: nextPercentile, e1rmKg: (nextValue / 100) * bodyWeightKg }
  return { ...interpolate(band.pct, value), next, group }
}

function interpolate(
  values: readonly number[],
  value: number,
): Pick<LiftPercentile, 'percentile' | 'beyond'> {
  const { percentiles } = strengthNorms
  const at = (index: number) => ({
    percentile: percentiles.at(index) ?? 0,
    value: values.at(index) ?? 0,
  })
  const [first, last] = [at(0), at(-1)]
  if (value < first.value) return { percentile: first.percentile, beyond: 'below' }
  if (value > last.value) return { percentile: last.percentile, beyond: 'above' }
  const upperIndex = Math.max(
    1,
    values.findIndex((breakpoint) => breakpoint >= value),
  )
  const [lower, upper] = [at(upperIndex - 1), at(upperIndex)]
  const share = (value - lower.value) / (upper.value - lower.value)
  return {
    percentile: lower.percentile + share * (upper.percentile - lower.percentile),
    beyond: null,
  }
}

/**
 * The next percentile up as the app shows it in `unit`: the one-rep max that
 * reaches it, rounded up so that lifting it is enough, and how far `e1rmKg` is
 * from it, never 0. Null past the top.
 */
export function nextPlace(
  next: LiftPercentile['next'],
  e1rmKg: number,
  unit: WeightUnit,
): { percentile: number; e1rm: number; missing: number } | null {
  if (next === null) return null
  const e1rm = displayWeightUp(next.e1rmKg, unit)
  const missing = Math.round((e1rm - displayWeight(e1rmKg, unit)) * 10) / 10
  return { percentile: next.percentile, e1rm, missing: Math.max(0.1, missing) }
}

export type StandingNeed = 'sex' | 'birthYear' | 'bodyWeight'

export type StrengthStanding =
  // What the user still has to enter.
  | { kind: 'needs'; needs: StandingNeed[] }
  // Younger or older than the table covers.
  | { kind: 'outsideAges' }
  | PlacedStanding

export type PlacedStanding = LiftPercentile & {
  kind: 'standing'
  // The lift the percentile rests on: `value` is its estimated 1RM in kg.
  best: StrengthPoint
  // Whether it comes from a set of few reps, whose estimate is closer.
  fewReps: boolean
  bodyWeightKg: number
}

export interface StandingInput {
  exerciseId: string
  workouts: readonly Workout[]
  sets: readonly WorkoutSet[]
  profile: Pick<Profile, 'sex' | 'birthYear'> | null
  // Weigh-ins that are not deleted.
  weighIns: readonly Pick<BodyMetric, 'localDate' | 'measuredAt' | 'weightKg'>[]
  today: LocalDate
}

/**
 * The user's standing in an exercise on `today` (ADR-0006). Null for an exercise without norms, and for one with
 * no set lately that gives an estimated 1RM.
 */
export function strengthStanding(input: StandingInput): StrengthStanding | null {
  const { profile, today } = input
  const lift = standingLift(input.exerciseId)
  if (lift === null) return null
  const recent = recentBest(input)
  if (recent === null) return null

  const sex = profile?.sex ?? null
  const birthYear = profile?.birthYear ?? null
  const bodyWeightKg = recentWeight(input.weighIns, today)
  if (sex === null || birthYear === null || bodyWeightKg === null) {
    const needs: [StandingNeed, unknown][] = [
      ['sex', sex],
      ['birthYear', birthYear],
      ['bodyWeight', bodyWeightKg],
    ]
    return {
      kind: 'needs',
      needs: needs.filter(([, value]) => value === null).map(([need]) => need),
    }
  }

  const age = Number(today.slice(0, 4)) - birthYear
  const found = liftPercentile({ lift, sex, age, bodyWeightKg, e1rmKg: recent.best.value })
  if (found === null) return { kind: 'outsideAges' }
  return { kind: 'standing', ...found, ...recent, bodyWeightKg }
}

/**
 * The standing after `workout` when that workout raised it past a percentile
 * of the table, as of its day; else null, so also while the lift lies under
 * the table. A first standing inside the table counts as raised.
 */
export function raisedStanding(
  input: Omit<StandingInput, 'today'> & { workout: Workout },
): PlacedStanding | null {
  const { workout } = input
  const standingFrom = (workouts: readonly Workout[]) => {
    const standing = strengthStanding({ ...input, workouts, today: workout.localDate })
    return standing?.kind === 'standing' ? standing : null
  }
  const earlier = input.workouts.filter(({ startedAt }) => startedAt < workout.startedAt)
  const after = standingFrom([...earlier, workout])
  if (after === null || after.beyond === 'below') return null
  const before = standingFrom(earlier)
  if (before === null || before.beyond === 'below') return after
  // On the same step both have the same next percentile; null is past the top.
  const nextStep = ({ next }: PlacedStanding) => next?.percentile ?? Infinity
  return nextStep(after) > nextStep(before) ? after : null
}

// A day on the chart of the standing; `beyond` as in `LiftPercentile`.
export type StandingPoint = StrengthPoint & Pick<LiftPercentile, 'beyond'>

/**
 * The standing as it was on the day of each workout of the exercise, oldest
 * first, as points of the strength chart: `value` is the percentile, which may
 * rest on a better day before it, and `set` the workout's own best. Days without a recent weigh-in are left out. Empty when
 * every point lies past the same end of the table, whose line would be flat
 * whatever the user did.
 */
export function standingHistory(input: Omit<StandingInput, 'today'>): StandingPoint[] {
  const { exerciseId, workouts } = input
  if (standingLift(exerciseId) === null) return []
  const sets = input.sets.filter((set) => set.exerciseId === exerciseId)
  const placed = strengthHistory({ exerciseId, workouts, sets, measure: 'e1rm' }).flatMap(
    (point) => {
      const standing = strengthStanding({ ...input, sets, today: point.localDate })
      return standing?.kind === 'standing' ? [{ point, standing }] : []
    },
  )
  const [first] = placed
  const end = first?.standing.beyond ?? null
  if (end !== null && placed.every(({ standing }) => standing.beyond === end)) return []
  return placed.map(({ point, standing: { percentile, beyond } }) => ({
    ...point,
    value: percentile,
    beyond,
  }))
}

// The highest estimated 1RM of the last weeks: from a set of few reps when one
// comes close to the best of all, since the estimate drifts as the reps go up.
function recentBest({
  exerciseId,
  workouts,
  sets,
  today,
}: StandingInput): { best: StrengthPoint; fewReps: boolean } | null {
  const { days, fewReps, fewRepsShare } = domainConfig.strengthStanding
  const lately = workouts.filter(({ localDate }) => {
    const back = daysBetween(localDate, today)
    return back >= 0 && back < days
  })
  const bestOf = (from: readonly WorkoutSet[]) =>
    strengthHistory({ exerciseId, workouts: lately, sets: from, measure: 'e1rm' }).reduce<
      StrengthPoint | undefined
    >((top, point) => (top === undefined || point.value > top.value ? point : top), undefined)
  const any = bestOf(sets)
  if (any === undefined) return null
  const few = bestOf(sets.filter(({ reps }) => reps <= fewReps))
  return few !== undefined && few.value >= any.value * fewRepsShare
    ? { best: few, fewReps: true }
    : { best: any, fewReps: false }
}

function recentWeight(weighIns: StandingInput['weighIns'], today: LocalDate): number | null {
  const latest = dailyWeights(weighIns.filter(({ localDate }) => localDate <= today)).at(-1)
  if (latest === undefined) return null
  const back = daysBetween(latest.localDate, today)
  return back < domainConfig.strengthStanding.weighInDays ? latest.weightKg : null
}
