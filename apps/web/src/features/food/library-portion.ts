import { type LibraryFood, portionOf } from '@gainframe/shared'

import type { NewFood } from './new-food-sheet'

// A library food as a food to log: its first serving, named when the serving
// has a name ("1 scoop").
export function libraryPortion(food: LibraryFood): NewFood {
  const serving = food.servings[0] ?? { label: null, grams: 100 }
  return {
    name: food.name,
    ...portionOf(food, serving.grams),
    ...(serving.label !== null && { serving: serving.label }),
  }
}

export const librarySource = (food: LibraryFood): 'manual' | 'table' =>
  food.origin === 'own' ? 'manual' : 'table'

export const nameKey = (name: string) => name.trim().toLocaleLowerCase()
