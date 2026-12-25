import {
  addDays,
  currentFoods,
  entryIdsOf,
  domainConfig,
  type EatenFood,
  type Food,
  habitualFoods,
  type LocalDate,
  mainMealCount,
  type Meal,
  type MealItem,
  mealItemSchema,
  type MealType,
  movedMealTime,
  nutritionTotals,
  type NutritionTotals,
  pastFoods,
  type PastFood,
  repeatOffer,
  scalePortion,
  toLocalDate,
  usualBreakfastFoods,
  withLibraryPortions,
} from '@gainframe/shared'

import type { NewRow, Repositories } from './repositories'
import type { GainframeDb } from './schema'

export interface MealWithItems {
  meal: Meal
  items: MealItem[]
  totals: NutritionTotals
}

export interface FoodDay {
  meals: MealWithItems[]
  totals: NutritionTotals
}

export interface DayIntake extends NutritionTotals {
  localDate: LocalDate
  meals: number
  // How many of breakfast, lunch and dinner were logged (`fullDays`).
  mainMeals: number
}

/**
 * Each day from `from` to `to`, oldest first, with its live meals' totals and
 * how many meals were logged; a day without a meal has zeros.
 */
export async function intakeByDay(
  db: GainframeDb,
  from: LocalDate,
  to: LocalDate,
): Promise<DayIntake[]> {
  const { meals, items } = await eatenBetween(db, from, to)
  const days: DayIntake[] = []
  for (let date = from; date <= to; date = addDays(date, 1)) {
    const own = meals.filter((meal) => meal.localDate === date)
    const ids = new Set(own.map((meal) => meal.id))
    days.push({
      localDate: date,
      meals: own.length,
      mainMeals: mainMealCount(own.map(({ mealType }) => mealType)),
      ...nutritionTotals(items.filter((item) => ids.has(item.mealId))),
    })
  }
  return days
}

// The live meals from `from` to `to` and their live items, without reading the
// rest of the log.
async function eatenBetween(
  db: GainframeDb,
  from: LocalDate,
  to: LocalDate,
): Promise<{ meals: Meal[]; items: MealItem[] }> {
  const meals = await db.meals
    .where('localDate')
    .between(from, to, true, true)
    .filter((meal) => meal.deletedAt === null)
    .toArray()
  const items = await db.mealItems
    .where('mealId')
    .anyOf(meals.map((meal) => meal.id))
    .filter((item) => item.deletedAt === null)
    .toArray()
  return { meals, items }
}

/** A day's live meals, newest first, each with its live items in order. */
export async function foodDay(db: GainframeDb, date: LocalDate): Promise<FoodDay> {
  const meals = await db.meals
    .where('localDate')
    .equals(date)
    .filter((meal) => meal.deletedAt === null)
    .toArray()
  const items = await db.mealItems
    .where('mealId')
    .anyOf(meals.map((meal) => meal.id))
    .filter((item) => item.deletedAt === null)
    .toArray()
  const withItems = meals
    .toSorted((a, b) => b.eatenAt.localeCompare(a.eatenAt))
    .map((meal) => {
      const own = items
        .filter((item) => item.mealId === meal.id)
        .toSorted((a, b) => a.position - b.position)
      return { meal, items: own, totals: nutritionTotals(own) }
    })
  return { meals: withItems, totals: nutritionTotals(withItems.flatMap((meal) => meal.items)) }
}

/**
 * The foods of every past meal, for the frequent and recent lists; a food the
 * user saved under the same name gives its figures (M3-12).
 */
export async function knownFoods(
  db: GainframeDb,
  order: 'frequent' | 'recent',
): Promise<PastFood[]> {
  return withLibraryPortions(
    pastFoods(await db.mealItems.toArray(), order),
    await db.foods.toArray(),
  )
}

/**
 * The foods eaten on enough different days lately to count as habits, for the
 * Food tab's one-tap row; a food the user saved under the same name gives its
 * figures. `today` is the device's local date.
 */
export async function habitFoods(db: GainframeDb, today: LocalDate): Promise<PastFood[]> {
  return (await foodHabits(db, today)).foods
}

/**
 * The habit foods with the day and meal each live item of the habit window was
 * eaten at, for the Today card's gap suggestions.
 */
export async function foodHabits(
  db: GainframeDb,
  today: LocalDate,
): Promise<{ foods: PastFood[]; history: EatenFood[] }> {
  const from = addDays(today, 1 - domainConfig.habitFoods.windowDays)
  const [{ meals, items }, foods] = await Promise.all([
    eatenBetween(db, from, today),
    db.foods.toArray(),
  ])
  const mealOf = new Map(meals.map((meal) => [meal.id, meal]))
  const dated = items.flatMap((item) => {
    const meal = mealOf.get(item.mealId)
    return meal === undefined
      ? []
      : [{ ...item, localDate: meal.localDate, mealType: meal.mealType }]
  })
  return {
    foods: withLibraryPortions(habitualFoods(dated, today), foods),
    history: dated,
  }
}

/** The user's live foods and edits of table entries (M3-12). */
export async function savedFoods(db: GainframeDb): Promise<Food[]> {
  return currentFoods(await db.foods.toArray())
}

// Every edit of a table entry, including edits of an entry it replaced.
const editsOf = (db: GainframeDb, tableId: string) =>
  db.foods.where('tableId').anyOf(entryIdsOf(tableId)).toArray()

export type FoodValues = Omit<NewRow<Food>, 'tableId'>

/**
 * Saves a food: an own food by its id (a new one when `id` is null), or the
 * edit of a table entry, updating the current edit when there is one, so an
 * entry has one edit per device.
 */
export async function saveFood(
  db: GainframeDb,
  repos: Repositories,
  target: { id: string | null; tableId: string | null },
  values: FoodValues,
): Promise<Food> {
  return db.transaction('rw', db.foods, db.outbox, async () => {
    const edit =
      target.tableId === null ? undefined : currentFoods(await editsOf(db, target.tableId))[0]
    const id = target.id ?? edit?.id
    if (id !== undefined) return repos.foods.update(id, values)
    return repos.foods.create({ ...values, tableId: target.tableId })
  })
}

/**
 * Deletes an own food, or every edit of a table entry, which restores the
 * entry as shipped. Logged meals keep their figures either way.
 */
export async function removeFood(
  db: GainframeDb,
  repos: Repositories,
  target: { id: string | null; tableId: string | null },
): Promise<void> {
  await db.transaction('rw', db.foods, db.outbox, async () => {
    const rows = target.tableId === null ? [] : await editsOf(db, target.tableId)
    const ids = new Set([...rows.map((row) => row.id), ...(target.id === null ? [] : [target.id])])
    for (const id of ids) await repos.foods.remove(id)
  })
}

export type NewMealItem = Omit<NewRow<MealItem>, 'mealId' | 'position'>

/**
 * Logs a meal and its items in one transaction, so a meal never syncs without
 * its items. The day it counts for is computed in `timeZone` at `eatenAt`.
 * `name` is the dish name an estimate gave; without one the first item names
 * the meal. `pendingPhotoId` is the kept photo the meal was estimated from,
 * deleted in the same transaction so the photo is never logged twice.
 */
export async function logMeal(
  db: GainframeDb,
  repos: Repositories,
  values: {
    eatenAt: string
    timeZone: string
    mealType: MealType
    name?: string | null
    items: NewMealItem[]
    pendingPhotoId?: string
  },
): Promise<Meal> {
  return db.transaction('rw', [db.meals, db.mealItems, db.outbox, db.pendingPhotos], async () => {
    const meal = await repos.meals.create({
      eatenAt: values.eatenAt,
      localDate: toLocalDate(values.eatenAt, values.timeZone),
      mealType: values.mealType,
      name: values.name ?? null,
      photoKey: null,
    })
    for (const [position, item] of values.items.entries()) {
      await repos.mealItems.create({ ...item, mealId: meal.id, position })
    }
    if (values.pendingPhotoId !== undefined) await db.pendingPhotos.delete(values.pendingPhotoId)
    return meal
  })
}

/**
 * Makes a logged meal count for `day` (M3-19), with the time it reads as eaten
 * there (`movedMealTime`), both written together. Its items stay as they are.
 */
export async function moveMeal(
  repos: Repositories,
  meal: Meal,
  day: LocalDate,
  timeZone: string,
  now: string,
): Promise<void> {
  await repos.meals.update(meal.id, {
    eatenAt: movedMealTime(meal, day, timeZone, now),
    localDate: day,
  })
}

const copiedItems = (items: readonly MealItem[]): NewMealItem[] =>
  items
    .filter((item) => item.deletedAt === null)
    .map(({ name, grams, proteinG, kcal, source, aiRaw }) => ({
      name,
      grams,
      proteinG,
      kcal,
      source,
      aiRaw,
    }))

/**
 * Moves an item's portion by `deltaG`, protein and energy scaling with it, from
 * the grams read in the same transaction so quick taps all count (L-073). A
 * step to a portion the item schema rejects does nothing.
 */
export async function stepGrams(
  db: GainframeDb,
  repos: Repositories,
  itemId: string,
  deltaG: number,
): Promise<void> {
  await db.transaction('rw', db.mealItems, db.outbox, async () => {
    const item = await repos.mealItems.get(itemId)
    if (item === undefined) throw new Error(`No meal item ${itemId}`)
    const grams = item.grams + deltaG
    if (!mealItemSchema.shape.grams.safeParse(grams).success) return
    await repos.mealItems.update(itemId, scalePortion(item, grams))
  })
}

/**
 * Logs a meal's live items again at `eatenAt`, as a new meal of the same type
 * and name with the same grams and figures; each item keeps its source, so an
 * estimated item still carries its estimate (M4-12).
 */
export async function logMealAgain(
  db: GainframeDb,
  repos: Repositories,
  { meal, items }: MealWithItems,
  eatenAt: string,
  timeZone: string,
): Promise<Meal> {
  return logMeal(db, repos, {
    eatenAt,
    timeZone,
    mealType: meal.mealType,
    name: meal.name,
    items: copiedItems(items),
  })
}

export interface MealOffer {
  from: 'usual' | 'yesterday'
  mealType: MealType
  name: string | null
  items: NewMealItem[]
}

/**
 * The meal the Food tab offers to log in one tap at `mealType`, or null: at
 * breakfast the user's usual breakfast once it is known (M9-04), otherwise
 * yesterday's meal of that type when it was routine (`repeatOffer`, M4-12).
 * Nothing once today has a meal of that type. `today` is the device's local
 * date.
 */
export async function mealToOffer(
  db: GainframeDb,
  today: LocalDate,
  mealType: MealType,
): Promise<MealOffer | null> {
  const todays = await foodDay(db, today)
  if (todays.meals.some(({ meal }) => meal.mealType === mealType)) return null
  if (mealType === 'breakfast') {
    const usual = await usualBreakfastPortions(db, today)
    if (usual.length > 0) {
      const items = usual.map(({ name, grams, proteinG, kcal }): NewMealItem => ({
        name,
        grams,
        proteinG,
        kcal,
        source: 'frequent',
        aiRaw: null,
      }))
      return { from: 'usual', mealType, name: null, items }
    }
  }
  const [yesterday, habits] = await Promise.all([
    foodDay(db, addDays(today, -1)),
    habitFoods(db, today),
  ])
  const repeat = repeatOffer({
    yesterday: yesterday.meals,
    today: todays.meals,
    habitFoods: habits,
    mealType,
  })
  return repeat === null
    ? null
    : { from: 'yesterday', mealType, name: repeat.meal.name, items: copiedItems(repeat.items) }
}

// The usual breakfast's foods; one the user saved under the same name gives
// its figures, as in the frequent foods.
async function usualBreakfastPortions(db: GainframeDb, today: LocalDate) {
  const from = addDays(today, -domainConfig.learnedFacts.breakfastDays)
  const [{ meals, items }, foods] = await Promise.all([
    eatenBetween(db, from, today),
    db.foods.toArray(),
  ])
  return withLibraryPortions(usualBreakfastFoods({ today, meals, items }), foods)
}
