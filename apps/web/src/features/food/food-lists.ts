import {
  domainConfig,
  foodKey,
  type LibraryFood,
  type MealType,
  type PastFood,
  searchFoods,
  searchPastFoods,
} from '@gainframe/shared'

const keyOf = (food: { name: string }) => foodKey(food.name)
const keysOf = (foods: readonly { name: string }[]) => new Set(foods.map(keyOf))
const isMine = (food: LibraryFood) => food.origin !== 'table'

/** The library by name. The user's foods and edits win a name shared with a table entry. */
export function libraryByName(library: readonly LibraryFood[]): Map<string, LibraryFood> {
  const table = library.filter((food) => !isMine(food))
  return new Map([...table, ...library.filter(isMine)].map((food) => [keyOf(food), food]))
}

/**
 * The manual screen's lists before a search, each food in one of them only: the
 * foods eaten most often, the latest others, and the saved foods in neither.
 * `starters` are the meal's everyday foods, for a user with no food of their
 * own. `chosen` are the picks from the table that neither the saved foods nor
 * the starters hold, so a chosen food stays on the screen after its search.
 */
export function browseLists<Pick extends { food: { name: string }; source: string }>({
  library,
  past,
  mealType,
  noFoods,
  picks,
}: {
  library: readonly LibraryFood[]
  // Most often eaten first (`knownFoods`).
  past: readonly PastFood[]
  mealType: MealType
  noFoods: boolean
  picks: readonly Pick[]
}) {
  const mine = library.filter(isMine)
  const frequent = past.slice(0, domainConfig.frequentFoods)
  const usual = keysOf(frequent)
  const recent = past
    .filter((food) => !usual.has(keyOf(food)))
    .toSorted((a, b) => b.lastAt.localeCompare(a.lastAt))
    .slice(0, domainConfig.frequentFoods)
  const listed = keysOf([...frequent, ...recent])
  const starters = noFoods
    ? domainConfig.starterFoods[mealType].flatMap(
        (id) => library.find((food) => food.key === id) ?? [],
      )
    : []
  const held = keysOf([...mine, ...starters])
  return {
    mine: mine.filter((food) => !listed.has(keyOf(food))),
    chosen: picks.filter(({ source, food }) => source === 'table' && !held.has(keyOf(food))),
    starters,
    frequent,
    recent,
  }
}

/**
 * The matches of a search, each name once: the user's foods, then foods known
 * only from logged meals, then the food table's.
 */
export function searchLists(
  library: readonly LibraryFood[],
  past: readonly PastFood[],
  query: string,
) {
  const matches = searchFoods(library, query)
  const mine = matches.filter(isMine)
  const mineNames = keysOf(mine)
  const logged = searchPastFoods(past, query).filter((food) => !mineNames.has(keyOf(food)))
  const shown = keysOf([...mine, ...logged])
  const table = matches
    .filter((food) => !isMine(food) && !shown.has(keyOf(food)))
    .slice(0, domainConfig.foodTableResults)
  return { mine, logged, table }
}
