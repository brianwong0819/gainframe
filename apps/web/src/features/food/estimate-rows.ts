import {
  type FoodEstimateItem,
  type MealItem,
  type MealItemSource,
  type OilSauce,
  oilSauceKcal,
  spreadKcal,
} from '@gainframe/shared'

import type { NewFood } from './new-food-sheet'

// An estimated item as the user has checked it: `remember` is set when its
// name was corrected with "remember this correction" on; `refigure` follows
// the estimate again of an item renamed to a food the library does not have.
export type EstimatedRow = FoodEstimateItem & {
  kind: 'estimated'
  remember: boolean
  refigure: 'pending' | 'done' | 'failed' | null
}

// A food the user added because the estimate missed it (M3-17): their own
// entry, not the model's.
export type AddedRow = NewFood & { kind: 'added'; source: AddedSource }
export type AddedSource = Exclude<MealItemSource, 'ai'>

// The rows of the confirm screen. Added rows come after the estimated ones.
export type EstimateRow = EstimatedRow | AddedRow

export const toRows = (items: readonly FoodEstimateItem[]): EstimatedRow[] =>
  items.map((item) => ({ ...item, kind: 'estimated', remember: false, refigure: null }))

export const estimatedRows = (rows: readonly EstimateRow[]) =>
  rows.filter((row) => row.kind === 'estimated')

export const addedRows = (rows: readonly EstimateRow[]) =>
  rows.filter((row) => row.kind === 'added')

// The energy of the oil and sauce choice, which judges only what the model
// estimated: an added food's figures are already the user's own.
export const oilKcalOf = (rows: readonly EstimateRow[], oilSauce: OilSauce) =>
  oilSauceKcal(estimatedRows(rows), oilSauce)

// The meal items to store, the oil and sauce energy spread over the estimated
// ones. Those keep the model's output in `aiRaw`; an added food has none, so it
// carries no AI tag and is never sent as a correction.
export function mealItemsOf(
  rows: readonly EstimateRow[],
  choices: {
    oilSauce: OilSauce
    assumptions: string | null
    nameOf: (row: EstimatedRow) => string
  },
): Pick<MealItem, 'name' | 'grams' | 'proteinG' | 'kcal' | 'source' | 'aiRaw'>[] {
  const { oilSauce, assumptions, nameOf } = choices
  return [
    ...spreadKcal(estimatedRows(rows), oilKcalOf(rows, oilSauce)).map((row) => ({
      name: nameOf(row),
      grams: row.grams,
      proteinG: row.proteinG,
      kcal: row.kcal,
      source: 'ai' as const,
      // JSON has no undefined: an item from before vision v5 stores a null label.
      aiRaw: {
        ...row.raw,
        label: row.raw.label ?? null,
        remember: row.remember,
        oilSauce,
        assumptions,
      },
    })),
    ...addedRows(rows).map(({ name, grams, proteinG, kcal, source }) => ({
      name,
      grams,
      proteinG,
      kcal,
      source,
      aiRaw: null,
    })),
  ]
}

export const totalsOf = (items: readonly Pick<MealItem, 'proteinG' | 'kcal'>[]) =>
  items.reduce(
    (sum, item) => ({ proteinG: sum.proteinG + item.proteinG, kcal: sum.kcal + item.kcal }),
    { proteinG: 0, kcal: 0 },
  )
