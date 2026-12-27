import { domainConfig } from '../config.ts'
import type { LighterWeek } from '../schemas/lighter-week.ts'
import type { LocalDate } from '../schemas/row.ts'
import type { Workout } from '../schemas/workout.ts'
import { addDays } from './nutrition.ts'

// The days of a lighter week; `deletedAt` is set on one taken back.
export type LighterDays = Pick<LighterWeek, 'startsOn' | 'endsOn' | 'deletedAt'>

const live = (weeks: readonly LighterDays[]) => weeks.filter(({ deletedAt }) => deletedAt === null)

/** Whether a workout on `day` is, or was, a lighter one. */
export function inLighterWeek(weeks: readonly LighterDays[], day: LocalDate): boolean {
  return live(weeks).some(({ startsOn, endsOn }) => startsOn <= day && day <= endsOn)
}

/** Whether any day of `from` to `to` was in a lighter week. */
export function overlapsLighterWeek(
  weeks: readonly LighterDays[],
  from: LocalDate,
  to: LocalDate,
): boolean {
  return live(weeks).some(({ startsOn, endsOn }) => startsOn <= to && from <= endsOn)
}

/**
 * Whether the weekly report's week, seven days from `weekStart`, was a lighter
 * one (M5-09): at least `domainConfig.weeklyReport.lighterShare` of its finished
 * workouts were. A lighter week rarely starts on a Monday, so it covers parts
 * of two reported weeks.
 */
export function lighterReportWeek(
  weeks: readonly LighterDays[],
  workouts: readonly Pick<Workout, 'localDate' | 'endedAt' | 'deletedAt'>[],
  weekStart: LocalDate,
): boolean {
  const weekEnd = addDays(weekStart, 6)
  const done = workouts.filter(
    ({ localDate, endedAt, deletedAt }) =>
      deletedAt === null && endedAt !== null && weekStart <= localDate && localDate <= weekEnd,
  )
  const lighter = done.filter(({ localDate }) => inLighterWeek(weeks, localDate))
  return (
    lighter.length > 0 && lighter.length >= done.length * domainConfig.weeklyReport.lighterShare
  )
}

/**
 * The lighter week in progress or about to start; null without one. Two
 * devices may each have started one before they synced: the one that ends last
 * counts.
 */
export function currentLighterWeek<T extends LighterDays>(
  weeks: readonly T[],
  today: LocalDate,
): T | null {
  const open = weeks.filter(({ deletedAt, endsOn }) => deletedAt === null && endsOn >= today)
  return open.toSorted((a, b) => b.endsOn.localeCompare(a.endsOn))[0] ?? null
}

/**
 * The days a lighter week started on `today` covers: seven from today, or from
 * tomorrow when today already has a workout, whose sets were not halved.
 */
export function newLighterWeek(
  today: LocalDate,
  trainedToday: boolean,
): Pick<LighterWeek, 'startsOn' | 'endsOn'> {
  const startsOn = trainedToday ? addDays(today, 1) : today
  return { startsOn, endsOn: addDays(startsOn, domainConfig.lighterWeek.days - 1) }
}

/** The sets a lighter workout does of `sets` planned ones: half, rounded up. */
export function lighterSets(sets: number): number {
  return Math.ceil(sets * domainConfig.lighterWeek.share)
}

/** The first day after the latest lighter week; null when there was none. */
export function afterLighterWeeks(weeks: readonly LighterDays[]): LocalDate | null {
  const last = live(weeks)
    .map(({ endsOn }) => endsOn)
    .toSorted()
    .at(-1)
  return last === undefined ? null : addDays(last, 1)
}
