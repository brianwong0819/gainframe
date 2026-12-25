import { domainConfig } from '../config.ts'
import type { Meal, MealItem, MealType } from '../schemas/food.ts'
import type { FoodEstimateItem } from '../schemas/food-estimate.ts'
import { type LocalDate, localDateSchema } from '../schemas/row.ts'
import { instantAt, localHour, toLocalDate } from './local-date.ts'

export interface NutritionTotals {
  proteinG: number
  kcal: number
}

// The protein and energy of a meal or a day: the sum of its live items.
// Deleted items count for nothing. Figures are summed unrounded; the screens
// round when they show them, so a day of small items does not drift.
export function nutritionTotals(
  items: readonly Pick<MealItem, 'proteinG' | 'kcal' | 'deletedAt'>[],
): NutritionTotals {
  let proteinG = 0
  let kcal = 0
  for (const item of items) {
    if (item.deletedAt !== null) continue
    proteinG += item.proteinG
    kcal += item.kcal
  }
  return { proteinG, kcal }
}

// When a meal logged for `day` was eaten: `now` when `day` is today in
// `timeZone`, otherwise the usual time of its meal type on that day, so a meal
// logged late counts for the day the user picked.
export function mealTimeOn(
  day: LocalDate,
  mealType: MealType,
  timeZone: string,
  now: string,
): string {
  if (toLocalDate(now, timeZone) === day) return now
  return instantAt(day, domainConfig.pastMealHours[mealType], timeZone)
}

// When a meal reads as eaten once it is moved to `day` (M3-19). On the day of
// its own clock time it keeps that time, and so does a meal eaten in the small
// hours that moves to the day before: a late supper keeps its real time there
// and stands at the end of that day. On any other day it is timed like a meal
// logged late (`mealTimeOn`).
export function movedMealTime(
  meal: Pick<Meal, 'eatenAt' | 'mealType'>,
  day: LocalDate,
  timeZone: string,
  now: string,
): string {
  const eatenOn = toLocalDate(meal.eatenAt, timeZone)
  if (day === eatenOn) return meal.eatenAt
  const smallHours = localHour(meal.eatenAt, timeZone) < domainConfig.mealHours.breakfast
  if (smallHours && day === addDays(eatenOn, -1)) return meal.eatenAt
  return mealTimeOn(day, meal.mealType, timeZone, now)
}

// The meal type for a meal logged at `hour` (0 to 23) on the device's clock.
export function mealTypeAt(hour: number): MealType {
  const { breakfast, lunch, snack, dinner, supper } = domainConfig.mealHours
  if (hour < breakfast || hour >= supper) return 'snack'
  if (hour < lunch) return 'breakfast'
  if (hour < snack) return 'lunch'
  if (hour < dinner) return 'snack'
  return 'dinner'
}

// A food the user has eaten before, as one portion: the figures of its latest
// use, how often it was eaten and when last.
export interface PastFood {
  name: string
  grams: number
  proteinG: number
  kcal: number
  count: number
  lastAt: string
}

// Two names are the same food when they differ only in case or outer spaces.
export const foodKey = (name: string) => name.trim().toLocaleLowerCase()

// The user's foods, derived from past meal items (there is no food table of
// their own): one entry per name, ignoring case, with the portion and figures
// of its latest use. Deleted items are skipped. `frequent` orders by how often
// a food was eaten, then by how recently; `recent` by how recently.
export function pastFoods(
  items: readonly Pick<
    MealItem,
    'name' | 'grams' | 'proteinG' | 'kcal' | 'createdAt' | 'deletedAt'
  >[],
  order: 'frequent' | 'recent',
): PastFood[] {
  const foods = new Map<string, PastFood>()
  for (const item of items) {
    if (item.deletedAt !== null) continue
    const key = foodKey(item.name)
    const known = foods.get(key)
    const latest = known === undefined || item.createdAt > known.lastAt
    foods.set(key, {
      ...(latest
        ? { name: item.name, grams: item.grams, proteinG: item.proteinG, kcal: item.kcal }
        : known),
      count: (known?.count ?? 0) + 1,
      lastAt: latest ? item.createdAt : known.lastAt,
    })
  }
  const byRecent = (a: PastFood, b: PastFood) => b.lastAt.localeCompare(a.lastAt)
  return [...foods.values()].sort(
    order === 'recent' ? byRecent : (a, b) => b.count - a.count || byRecent(a, b),
  )
}

// The foods eaten often enough to be habits (the Food tab's frequent row): on
// at least `minDays` different local days within the last `windowDays` days
// ending `today`. Ordered by the days eaten, then by how recently; each food
// has the portion and figures of its latest use in the window. Days come from
// the meal's `localDate`, never from a timestamp.
export function habitualFoods(
  items: readonly (Pick<
    MealItem,
    'name' | 'grams' | 'proteinG' | 'kcal' | 'createdAt' | 'deletedAt'
  > & { localDate: LocalDate })[],
  today: LocalDate,
): PastFood[] {
  const { minDays, windowDays } = domainConfig.habitFoods
  const from = addDays(today, 1 - windowDays)
  const inWindow = items.filter((item) => item.localDate >= from && item.localDate <= today)
  const days = new Map<string, Set<LocalDate>>()
  for (const item of inWindow) {
    if (item.deletedAt !== null) continue
    const key = foodKey(item.name)
    days.set(key, (days.get(key) ?? new Set()).add(item.localDate))
  }
  const daysOf = (food: PastFood) => days.get(foodKey(food.name))?.size ?? 0
  return pastFoods(inWindow, 'frequent')
    .filter((food) => daysOf(food) >= minDays)
    .sort((a, b) => daysOf(b) - daysOf(a) || b.lastAt.localeCompare(a.lastAt))
}

// The calendar day `days` after `date` (before, when negative). Arithmetic on
// a date that is already local, in UTC, so no time zone can move it.
export function addDays(date: LocalDate, days: number): LocalDate {
  const noon = Date.parse(`${date}T12:00:00.000Z`) + days * 24 * 60 * 60 * 1000
  return localDateSchema.parse(new Date(noon).toISOString().slice(0, 10))
}

// An item's figures for a new portion size: protein and energy scale with the
// grams, since both are per portion of the same food.
export function scalePortion(
  item: Pick<MealItem, 'grams' | 'proteinG' | 'kcal'>,
  grams: number,
): Pick<MealItem, 'grams' | 'proteinG' | 'kcal'> {
  const ratio = grams / item.grams
  return { grams, proteinG: item.proteinG * ratio, kcal: item.kcal * ratio }
}

type Figures = Pick<FoodEstimateItem, 'grams' | 'proteinG' | 'kcal' | 'nutrients'>

// The figures for a portion of `grams` of a food the model estimated again
// from its name (an estimated item renamed on the confirm screen): the
// estimate's items are summed and scaled to the portion, since the portion
// came from the photo. `model` when any item had no table entry. Null when
// the estimate had no items.
export function reestimatedFigures(grams: number, estimate: readonly Figures[]): Figures | null {
  const sum = estimate.reduce(
    (total, item) => ({
      grams: total.grams + item.grams,
      proteinG: total.proteinG + item.proteinG,
      kcal: total.kcal + item.kcal,
    }),
    { grams: 0, proteinG: 0, kcal: 0 },
  )
  if (sum.grams <= 0) return null
  return {
    ...scalePortion(sum, grams),
    nutrients: estimate.some((item) => item.nutrients === 'model') ? 'model' : 'table',
  }
}

// A food eaten on a day at a meal, for the habits behind the gap suggestions.
export interface EatenFood {
  name: string
  localDate: LocalDate
  mealType: MealType
}

// A food suggested to fill the protein gap: its portion, the protein still
// missing after it (0 when it covers the gap), and the reasons shown with it.
export interface GapFood extends PastFood {
  leftG: number
  usualNow: boolean
  lean: boolean
}

// Up to `gapFoods.max` of the user's habit foods to close today's protein gap
// (Today's card; a rule, no model). Each is one portion as usually eaten,
// ranked by how well it fits the gap and the energy left, whether it is what
// the user usually eats at this meal, how much of a habit it is, its protein
// per kcal, and whether it was already eaten today (weights in
// `domainConfig.gapFoods`). `history` holds the days and meals the foods were
// eaten on, today's included; `kcalLeft` is null without an energy target.
export function suggestGapFoods(
  foods: readonly PastFood[],
  history: readonly EatenFood[],
  now: { gapG: number; kcalLeft: number | null; mealType: MealType; today: LocalDate },
): GapFood[] {
  const config = domainConfig.gapFoods
  const { weights } = config
  const usable = foods.filter((food) => food.proteinG > 0)
  if (now.gapG <= 0 || usable.length === 0) return []
  const days = new Map<string, { all: Set<LocalDate>; now: Set<LocalDate>; today: boolean }>()
  for (const eaten of history) {
    const key = foodKey(eaten.name)
    const entry = days.get(key) ?? { all: new Set(), now: new Set(), today: false }
    entry.all.add(eaten.localDate)
    if (eaten.mealType === now.mealType) entry.now.add(eaten.localDate)
    if (eaten.localDate === now.today) entry.today = true
    days.set(key, entry)
  }
  const mostDays = Math.max(1, ...usable.map((food) => days.get(foodKey(food.name))?.all.size ?? 0))
  const scored = usable.map((food) => {
    const entry = days.get(foodKey(food.name))
    const dayCount = entry?.all.size ?? 0
    const nowShare = dayCount === 0 ? 0 : (entry?.now.size ?? 0) / dayCount
    const per100Kcal = food.kcal > 0 ? (food.proteinG * 100) / food.kcal : config.leanPer100Kcal
    const covered = Math.min(food.proteinG / now.gapG, 1)
    const over = Math.min(Math.max(food.proteinG - now.gapG, 0) / now.gapG, 1)
    const kcalOver = now.kcalLeft === null ? 0 : Math.max(food.kcal - Math.max(now.kcalLeft, 0), 0)
    const score =
      weights.protein * (covered - config.overshoot * over) -
      weights.kcal * Math.min(kcalOver / config.kcalOverScale, 1) +
      weights.usualNow * nowShare +
      weights.habit * (dayCount / mostDays) +
      weights.lean * Math.min(per100Kcal / config.leanPer100Kcal, 1) -
      (entry?.today === true ? weights.eatenToday : 0)
    const suggestion: GapFood = {
      ...food,
      leftG: Math.max(now.gapG - food.proteinG, 0),
      usualNow: nowShare >= config.usualShare,
      lean: per100Kcal >= config.leanPer100Kcal,
    }
    return { suggestion, score }
  })
  return scored
    .toSorted((a, b) => b.score - a.score)
    .slice(0, config.max)
    .map(({ suggestion }) => suggestion)
}
