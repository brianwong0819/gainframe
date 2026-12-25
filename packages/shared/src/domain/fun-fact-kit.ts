import { domainConfig, type funFactReferences } from '../config.ts'
import type { Food } from '../schemas/food.ts'
import type { LocalDate } from '../schemas/row.ts'
import type { WorkoutSet } from '../schemas/workout.ts'
import { daysBetween } from './body-weight.ts'
import type { Journey, JourneyFoodDay } from './journey.ts'
import { localHour } from './local-date.ts'
import { hasClock, type WorkoutSummaryEntry } from './workout-summary.ts'

const config = domainConfig.funFacts

export type FunFactGroup = 'body' | 'strength' | 'volume' | 'time' | 'food' | 'habit'

// The figures a fact's wording fills in; a string is an exercise id, a food
// name, a date or a choice of wording.
export type FunValues = Record<string, number | string>

// accent: the user's own figure. soft: the part of a cell, or the share, the
// legend names second. muted: what the figure is compared with.
export type FunTone = 'accent' | 'soft' | 'muted'

export type FunUnit = 'kg' | 'percent' | 'ratio' | 'count' | 'days' | 'g' | 'hours' | 'minutes'

// A bar's label: a key of the catalog's labels, filled with `values`; an
// `exerciseId` value names the exercise.
export interface FunLabel {
  key: string
  values?: FunValues
}

export interface FunBar {
  label: FunLabel
  value: number
  unit: FunUnit
  tone: Exclude<FunTone, 'soft'>
}

export type FunGraphic =
  // One cell for each `perCell` of the figure; the legend says what one is.
  | { kind: 'units'; shape: 'square' | 'dot' | 'wide' | 'tall'; perCell: number; cells: FunTone[] }
  | { kind: 'bars'; rows: FunBar[] }
  // A barbell with the plates on each side, first time and now.
  | { kind: 'plates'; rows: { label: 'first' | 'now'; kg: number; plates: number[] }[] }
  // Points on a 24-hour strip, in hours.
  | { kind: 'day'; hours: number[] }

export interface FunFact {
  id: string
  group: FunFactGroup
  values: FunValues
  graphic: FunGraphic
}

export interface FunFactInput {
  journey: Journey
  // The finished workouts, as `summarizeHistory` returns them.
  entries: readonly WorkoutSummaryEntry[]
  foodDays: readonly JourneyFoodDay[]
  // One name per logged meal item.
  foodNames: readonly string[]
  // The user's food rows; an edit of a reference food's table entry replaces
  // its figures.
  foods: readonly Food[]
  isBarbell: (exerciseId: string) => boolean
  timeZone: string
  today: LocalDate
}

export type Reference = keyof typeof funFactReferences

export interface FunTemplate {
  id: string
  group: FunFactGroup
  // The references its figures use, each with a cited source.
  uses: readonly Reference[]
  fact: (stats: Stats) => Pick<FunFact, 'values' | 'graphic'> | null
}

export const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0)
export const mean = (values: readonly number[]) =>
  values.length === 0 ? null : sum(values) / values.length
export const round = (value: number, places = 0) => Math.round(value * 10 ** places) / 10 ** places

export const counted = (set: WorkoutSet) =>
  set.completedAt !== null && set.kind !== 'warmup' && set.reps > 0

// A unit grid of `value`: one accent cell per `perCell`, the smallest step of
// `cellSizes` that fits `maxCells`, and a soft cell for a remainder of at
// least a tenth of one. With `soft`, the grid shows two shares of a whole
// instead, each rounded to whole cells: `value` in accent, `soft` after it.
export function units(
  value: number,
  shape: Extract<FunGraphic, { kind: 'units' }>['shape'],
  soft?: number,
): FunGraphic {
  const total = value + (soft ?? 0)
  const perCell =
    config.cellSizes.find((size) => Math.ceil(total / size) <= config.maxCells) ??
    config.cellSizes.at(-1) ??
    1
  const repeat = (count: number, tone: FunTone): FunTone[] =>
    Array.from({ length: count }, () => tone)
  if (soft !== undefined) {
    const cells = [
      ...repeat(Math.round(value / perCell), 'accent'),
      ...repeat(Math.round(soft / perCell), 'soft'),
    ]
    return { kind: 'units', shape, perCell, cells }
  }
  const whole = Math.floor(value / perCell)
  const part = value / perCell - whole >= 0.1 ? 1 : 0
  return {
    kind: 'units',
    shape,
    perCell,
    cells: [...repeat(whole, 'accent'), ...repeat(part, 'soft')],
  }
}

export const bar = (
  key: string,
  value: number,
  unit: FunUnit,
  accent: boolean,
  values?: FunValues,
) => ({
  label: values === undefined ? { key } : { key, values },
  value,
  unit,
  tone: accent ? ('accent' as const) : ('muted' as const),
})

export type Stats = ReturnType<typeof statsOf>

// The time between consecutive sets of a workout, in seconds, leaving out
// gaps longer than `restMaxS`.
function restS({ summary }: WorkoutSummaryEntry): number {
  const times = summary.exercises
    .flatMap((each) => each.sets)
    .flatMap(({ completedAt }) => (completedAt === null ? [] : [Date.parse(completedAt)]))
    .toSorted((a, b) => a - b)
  return sum(
    times.slice(1).map((time, index) => {
      const gap = (time - (times[index] ?? time)) / 1000
      return gap <= config.restMaxS ? gap : 0
    }),
  )
}

export function statsOf(input: FunFactInput) {
  const { journey, today } = input
  const entries = input.entries.toSorted(
    (a, b) => Date.parse(a.workout.startedAt) - Date.parse(b.workout.startedAt),
  )
  const working = entries
    .flatMap(({ summary }) => summary.exercises.flatMap((each) => each.sets))
    .filter(counted)
  const weight = journey.weight
  const gainKg = weight?.changeKg ?? null
  // Finished days only: today is not over.
  const foodDays = input.foodDays.filter(
    ({ localDate, meals }) => meals > 0 && localDate >= journey.dayOne && localDate < today,
  )
  return {
    input,
    journey,
    entries,
    working,
    volumeKg: sum(entries.map(({ summary }) => summary.volumeKg)),
    reps: sum(working.map(({ reps }) => reps)),
    hours: sum(entries.map(({ summary }) => summary.durationS ?? 0)) / 3600,
    restHours: sum(entries.map(restS)) / 3600,
    // Local start times, from 0 to 24, of the workouts that have one.
    starts: entries
      .filter(({ workout }) => hasClock(workout))
      .map(({ workout }) => localHour(workout.startedAt, input.timeZone)),
    weightNow: weight?.latest.averageKg ?? null,
    firstKg: weight?.firstKg ?? null,
    // Null unless the seven-day average rose since day one.
    gainKg: gainKg !== null && gainKg > 0 ? gainKg : null,
    lifts: journey.lifts.filter(({ measure }) => measure === 'e1rm'),
    foodDays,
    proteinG: sum(foodDays.map(({ proteinG }) => proteinG)),
    kcal: sum(foodDays.map(({ kcal }) => kcal)),
    // From day one to yesterday.
    pastDays: daysBetween(journey.dayOne, today),
  }
}
