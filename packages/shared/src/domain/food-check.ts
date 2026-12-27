import { domainConfig } from '../config.ts'
import { fullDays, type MealDay } from './full-days.ts'
import type { NutritionTotals } from './nutrition.ts'

export interface FoodCheck {
  loggedDays: number
  // The average energy of the logged days less the daily target.
  kcalVsTarget: number
  proteinMetDays: number
  // The average protein of the logged days; null when none was logged.
  averageProteinG: number | null
}

/**
 * Whether protein that is no longer being added to, a finished day's or an
 * average, is close enough to the target to meet it
 * (`domainConfig.foodCheck.proteinMetShare`). Today counts to the full target.
 */
export function proteinReached(proteinG: number, targetG: number): boolean {
  return proteinG >= targetG * domainConfig.foodCheck.proteinMetShare
}

// Whether a finished day met the protein target; a day without a meal never does.
export function proteinMet(day: { proteinG: number; meals: number }, targetG: number): boolean {
  return day.meals > 0 && proteinReached(day.proteinG, targetG)
}

// How the food log compares with the daily targets over a span of days, over
// every day with a meal logged: a day without one says nothing about what was
// eaten, so it is neither a miss nor zero energy. A caller that judges what was
// eaten passes full days only (`fullDays`).
export function foodCheck(
  days: readonly (NutritionTotals & { meals: number })[],
  targets: { proteinG: number; kcal: number },
): FoodCheck {
  const logged = days.filter(({ meals }) => meals > 0)
  const met = logged.filter((each) => proteinMet(each, targets.proteinG))
  const averageKcal =
    logged.length === 0 ? 0 : logged.reduce((sum, { kcal }) => sum + kcal, 0) / logged.length
  return {
    loggedDays: logged.length,
    kcalVsTarget: logged.length === 0 ? 0 : averageKcal - targets.kcal,
    proteinMetDays: met.length,
    averageProteinG:
      logged.length === 0
        ? null
        : logged.reduce((sum, { proteinG }) => sum + proteinG, 0) / logged.length,
  }
}

export interface IntakeCheck<Day> {
  // The averages, over the full days only.
  full: FoodCheck
  // The days that met the protein target, of `proteinDays`: the full days and
  // the partly logged ones that met it anyway, since the rest of such a day
  // could only have added to it.
  proteinMetDays: number
  proteinDays: number
  // The partly logged days left out of both.
  leftOut: Day[]
}

/**
 * What the protein card and page say about a span of days (M9-13), and the
 * weekly report and plateau analysis about theirs (M5-09). `habitDays` are the
 * logged days that tell which of `days` are full, for a span too short to show
 * how many meals are usual; they include `days` themselves.
 */
export function intakeCheck<Day extends NutritionTotals & MealDay>(
  days: readonly Day[],
  targets: { proteinG: number; kcal: number },
  habitDays: readonly Day[] = days,
): IntakeCheck<Day> {
  const habitual = new Set(fullDays(habitDays).full)
  const full = days.filter((day) => habitual.has(day))
  const partial = days.filter((day) => day.meals > 0 && !full.includes(day))
  const leftOut = partial.filter((day) => !proteinMet(day, targets.proteinG))
  const check = foodCheck(full, targets)
  const metInPart = partial.length - leftOut.length
  return {
    full: check,
    proteinMetDays: check.proteinMetDays + metInPart,
    proteinDays: full.length + metInPart,
    leftOut,
  }
}

/** Targets for a user who set none: no day is known to meet them. */
export const NO_TARGETS = { proteinG: Infinity, kcal: 0 }

/**
 * The `logged_days` fact: the days a text may judge eating by. The prompts call
 * a log with few of them too thin to judge. When no day can be judged it is
 * every logged day, so that a text does not say nothing was logged.
 */
export function loggedDaysFact<Day>({ proteinDays, leftOut }: IntakeCheck<Day>): number {
  return proteinDays > 0 ? proteinDays : leftOut.length
}
