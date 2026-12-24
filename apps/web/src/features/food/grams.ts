import { mealItemSchema, type Portion } from '@gainframe/shared'

// One tap on an item's gram stepper, on the meal sheet and the confirm screen
// (design/food.md, "Food logging").
export const GRAM_STEP = 10

// Typed grams, or null for anything the item schema would reject.
export function parseGrams(text: string): number | null {
  const value = Number(text.trim().replace(',', '.'))
  if (text.trim() === '') return null
  return mealItemSchema.shape.grams.safeParse(value).success ? value : null
}

const portionSchema = mealItemSchema.pick({ grams: true, proteinG: true, kcal: true })

// Whether one meal item can hold this much: past the schema's limits the meal
// could not be saved.
export const fitsMealItem = (portion: Portion): boolean => portionSchema.safeParse(portion).success
