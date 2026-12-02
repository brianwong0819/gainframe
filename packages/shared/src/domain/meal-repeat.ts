import type { Meal, MealItem, MealType } from '../schemas/food.ts'
import { foodKey } from './nutrition.ts'

interface MealEntry {
  meal: Pick<Meal, 'mealType' | 'eatenAt' | 'deletedAt'>
  items: readonly Pick<MealItem, 'name' | 'deletedAt'>[]
}

// The meal of yesterday the Food tab offers to log again in one tap ("Same as
// yesterday's breakfast?", M4-12): the latest live meal of yesterday at
// `mealType` whose live items are all habit foods, so the offer only repeats a
// routine. Nothing is offered once today has a live meal of that type.
export function repeatOffer<T extends MealEntry>(input: {
  yesterday: readonly T[]
  today: readonly MealEntry[]
  habitFoods: readonly { name: string }[]
  mealType: MealType
}): T | null {
  const logged = input.today.some(
    ({ meal }) => meal.deletedAt === null && meal.mealType === input.mealType,
  )
  if (logged) return null
  const habits = new Set(input.habitFoods.map((food) => foodKey(food.name)))
  const routine = input.yesterday.filter(({ meal, items }) => {
    if (meal.deletedAt !== null || meal.mealType !== input.mealType) return false
    const live = items.filter((item) => item.deletedAt === null)
    return live.length > 0 && live.every((item) => habits.has(foodKey(item.name)))
  })
  return routine.toSorted((a, b) => b.meal.eatenAt.localeCompare(a.meal.eatenAt))[0] ?? null
}
