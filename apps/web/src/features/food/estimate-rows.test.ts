import type { FoodEstimateItem } from '@gainframe/shared'
import { describe, expect, it } from 'vitest'

import {
  type AddedRow,
  type EstimateRow,
  mealItemsOf,
  oilKcalOf,
  toRows,
  totalsOf,
} from './estimate-rows'

const rice: FoodEstimateItem = {
  name: 'Nasi lemak',
  entryId: null,
  grams: 300,
  proteinG: 18,
  kcal: 600,
  nutrients: 'model',
  confidence: 'medium',
  alternativeIds: [],
  raw: {
    seen: 'nasi lemak with egg',
    entryId: null,
    grams: 300,
    confidence: 'medium',
    alternativeIds: [],
    proteinPer100G: 6,
    kcalPer100G: 200,
  },
}
const egg: AddedRow = {
  kind: 'added',
  name: '水煮蛋',
  grams: 50,
  proteinG: 6,
  kcal: 78,
  source: 'table',
}
const rows: EstimateRow[] = [...toRows([rice]), egg]
const stored = (from: readonly EstimateRow[], oilSauce: 'less' | 'usual' | 'more') =>
  mealItemsOf(from, { oilSauce, assumptions: null, nameOf: (row) => row.name })

describe('mealItemsOf', () => {
  it('counts an added food in the totals', () => {
    expect(totalsOf(stored(rows, 'usual'))).toEqual({ proteinG: 24, kcal: 678 })
  })

  it("stores an added food as the user's own entry, after the estimated ones", () => {
    const [first, second] = stored(rows, 'usual')
    expect(first).toMatchObject({
      name: 'Nasi lemak',
      source: 'ai',
      aiRaw: { seen: 'nasi lemak with egg', label: null, remember: false, oilSauce: 'usual' },
    })
    expect(second).toEqual({
      name: '水煮蛋',
      grams: 50,
      proteinG: 6,
      kcal: 78,
      source: 'table',
      aiRaw: null,
    })
  })

  it('leaves an added food out of the oil and sauce energy', () => {
    // 3% of the 300 g the model estimated, at 9 kcal/g.
    expect(oilKcalOf(rows, 'more')).toBeCloseTo(81)
    expect(stored(rows, 'more').map((item) => item.kcal)).toEqual([681, 78])
    expect(oilKcalOf([egg], 'more')).toBe(0)
    expect(stored([egg], 'more').map((item) => item.kcal)).toEqual([78])
  })
})
