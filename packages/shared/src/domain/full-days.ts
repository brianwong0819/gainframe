import { domainConfig } from '../config.ts'
import type { MealType } from '../schemas/food.ts'
import { median } from './median.ts'

const { minMainMeals, usualShare, fewerMealsKcalShare } = domainConfig.fullDay

const MAIN_MEALS = ['breakfast', 'lunch', 'dinner'] as const satisfies readonly MealType[]

export interface MealDay {
  kcal: number
  meals: number
  // How many of breakfast, lunch and dinner were logged, each counted once.
  mainMeals: number
}

export const mainMealCount = (types: readonly MealType[]): number =>
  MAIN_MEALS.filter((type) => types.includes(type)).length

/**
 * The days of `days` on which everything eaten was probably logged (M9-05),
 * and how many logged days were left out. The user's own log sets the bar:
 * their usual number of main meals is three when at least `usualShare` of the
 * logged days hold all three, else `minMainMeals`, so someone who eats twice
 * a day is not left out. A day with the usual meals is full whatever its
 * energy, since a light day is still a real one. A day with fewer is full only
 * when its energy reaches `fewerMealsKcalShare` of the median day with the
 * usual meals: a skipped breakfast, not a forgotten dinner. Without any day
 * with the usual meals, no day is full.
 */
export function fullDays<Day extends MealDay>(
  days: readonly Day[],
): { full: Day[]; partialDays: number } {
  const logged = days.filter(({ meals }) => meals > 0)
  const withAll = logged.filter(({ mainMeals }) => mainMeals === MAIN_MEALS.length)
  const usualMeals = withAll.length >= logged.length * usualShare ? MAIN_MEALS.length : minMainMeals
  const usual = logged.filter(({ mainMeals }) => mainMeals >= usualMeals)
  const fewerMealsKcal =
    usual.length === 0 ? Infinity : fewerMealsKcalShare * median(usual.map(({ kcal }) => kcal))
  const full = logged.filter(
    ({ mainMeals, kcal }) => mainMeals >= usualMeals || kcal >= fewerMealsKcal,
  )
  return { full, partialDays: logged.length - full.length }
}
