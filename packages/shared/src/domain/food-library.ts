import type { Food, FoodServing } from '../schemas/food.ts'
import { currentEntryId } from '../food-table/replaced-entries.ts'
import type { FoodTableEntry, FoodTableSource } from '../schemas/food-table.ts'
import { searchByName } from './name-search.ts'

// table: a bundled entry as shipped. edited: an entry with the user's edit.
// own: a food the user created.
export type FoodOrigin = 'table' | 'edited' | 'own'

// A food as the user's library shows it (M3-12): the bundled table with the
// user's edits in place of the entries they replace, and the user's own foods.
// `key` is the table entry id, or the food's id for an own food. `name` is in
// the app's language; `nameZh`, `nameEn` and `aliases` are what search reads,
// so an edited entry is still found by its original names; `first` is set for
// the user's own foods and edits and for the table's plain foods.
export interface LibraryFood {
  key: string
  origin: FoodOrigin
  tableId: string | null
  foodId: string | null
  source: FoodTableSource | null
  name: string
  nameZh: string | null
  nameEn: string | null
  aliases: readonly string[]
  first: boolean
  proteinPer100G: number
  kcalPer100G: number
  servings: readonly FoodServing[]
}

export interface Portion {
  grams: number
  proteinG: number
  kcal: number
}

// The user's live foods, keeping only the latest edit of each table entry:
// two devices that edited the same entry before syncing both hold a row. An edit
// of an entry that has left the table is an edit of the one that replaced it.
export function currentFoods(foods: readonly Food[]): Food[] {
  const latest = new Map<string, Food>()
  for (const row of foods) {
    if (row.deletedAt !== null) continue
    const food = row.tableId === null ? row : { ...row, tableId: currentEntryId(row.tableId) }
    const key = food.tableId ?? food.id
    const known = latest.get(key)
    if (known === undefined || food.updatedAt > known.updatedAt) latest.set(key, food)
  }
  return [...latest.values()]
}

function tableServing(entry: FoodTableEntry, locale: 'zh' | 'en'): FoodServing {
  return { label: entry.servingLabel?.[locale] ?? null, grams: entry.servingG }
}

// The library in the app's language: the user's own foods, newest first, then
// the table in its order with each edited entry replaced by the user's edit.
export function foodLibrary(
  table: readonly FoodTableEntry[],
  foods: readonly Food[],
  locale: 'zh' | 'en',
): LibraryFood[] {
  const current = currentFoods(foods)
  const edits = new Map(current.flatMap((food) => (food.tableId ? [[food.tableId, food]] : [])))
  const own = current
    .filter((food) => food.tableId === null)
    .toSorted((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((food): LibraryFood => ({
      key: food.id,
      origin: 'own',
      tableId: null,
      foodId: food.id,
      source: null,
      name: food.name,
      nameZh: food.name,
      nameEn: null,
      aliases: [],
      first: true,
      proteinPer100G: food.proteinPer100G,
      kcalPer100G: food.kcalPer100G,
      servings: food.servings,
    }))
  const fromTable = table.map((entry): LibraryFood => {
    const edit = edits.get(entry.id)
    const names = {
      key: entry.id,
      tableId: entry.id,
      source: entry.source,
      nameZh: entry.nameZh,
      nameEn: entry.nameEn,
    }
    if (edit === undefined) {
      return {
        ...names,
        origin: 'table',
        foodId: null,
        name: locale === 'zh' ? entry.nameZh : entry.nameEn,
        aliases: [...entry.aliases, ...entry.searchNames],
        first: entry.plain,
        proteinPer100G: entry.proteinPer100G,
        kcalPer100G: entry.kcalPer100G,
        servings: [tableServing(entry, locale)],
      }
    }
    return {
      ...names,
      origin: 'edited',
      foodId: edit.id,
      name: edit.name,
      aliases: [...entry.aliases, ...entry.searchNames, edit.name],
      first: true,
      proteinPer100G: edit.proteinPer100G,
      kcalPer100G: edit.kcalPer100G,
      servings: edit.servings,
    }
  })
  return [...own, ...fromTable]
}

// The library's foods that match `query`, the user's own foods and edits before
// the table's. Every screen that searches the library lists them in this order.
// Of a list cut to `max`, the table keeps up to half, so that many own foods
// with a similar name do not push out the table's best match.
export function searchFoods(
  library: readonly LibraryFood[],
  query: string,
  max = Infinity,
): LibraryFood[] {
  const matches = searchByName(library, query)
  const own = matches.filter((food) => food.origin !== 'table')
  const table = matches.filter((food) => food.origin === 'table')
  const ownShown = own.slice(0, max - Math.min(table.length, Math.floor(max / 2)))
  return [...ownShown, ...table].slice(0, max)
}

// Past foods, known only by the name they were logged under, that match `query`.
export function searchPastFoods<T extends { name: string }>(
  past: readonly T[],
  query: string,
): T[] {
  const named = past.map((food) => ({ food, nameZh: food.name, nameEn: null }))
  return searchByName(named, query).map(({ food }) => food)
}

// A portion of `grams` of a food whose figures are per 100 g.
export function portionOf(
  food: Pick<LibraryFood, 'proteinPer100G' | 'kcalPer100G'>,
  grams: number,
): Portion {
  return {
    grams,
    proteinG: (food.proteinPer100G * grams) / 100,
    kcal: (food.kcalPer100G * grams) / 100,
  }
}

// Figures per 100 g from one portion, as a nutrition label gives them per
// serving ("24 g protein per 31 g scoop").
export function per100G(portion: Portion): Pick<Food, 'proteinPer100G' | 'kcalPer100G'> {
  return {
    proteinPer100G: (portion.proteinG * 100) / portion.grams,
    kcalPer100G: (portion.kcal * 100) / portion.grams,
  }
}

const nameKey = (name: string) => name.trim().toLocaleLowerCase()

// Past foods (derived from meal items) whose name is a food in the user's
// library take that food's figures for the amount last eaten, so an edit
// reaches the frequent and recent lists too; how much, how often and when a
// food was eaten stay as they were.
export function withLibraryPortions<T extends Portion & { name: string }>(
  past: readonly T[],
  foods: readonly Food[],
): T[] {
  const byName = new Map(currentFoods(foods).map((food) => [nameKey(food.name), food]))
  return past.map((item) => {
    const food = byName.get(nameKey(item.name))
    return food === undefined ? item : { ...item, ...portionOf(food, item.grams) }
  })
}
