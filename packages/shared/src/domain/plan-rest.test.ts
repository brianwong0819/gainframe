import { describe, expect, it } from 'vitest'

import type { LogType } from '../schemas/exercise.ts'
import { planItemSchema } from '../schemas/plan.ts'
import { planRests } from './plan-rest.ts'

const id = (n: number) => `0193a000-0000-7000-8000-${String(n).padStart(12, '0')}`
const item = (n: number, values: { restS: number | null; supersetGroup?: number }) =>
  planItemSchema.parse({
    id: id(n),
    userId: null,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
    deletedAt: null,
    planId: id(100),
    planDayId: id(101),
    exerciseId: id(200 + n),
    position: n,
    supersetGroup: null,
    targetSets: 3,
    repsMin: 8,
    repsMax: 12,
    note: null,
    ...values,
  })

describe('planRests', () => {
  it('takes lifts outside supersets, with the exercise’s rest when the item has none', () => {
    const types = new Map<string, LogType>([[id(205), 'duration']])
    const rests = planRests(
      [
        item(1, { restS: 120 }),
        item(2, { restS: null }),
        item(3, { restS: 90, supersetGroup: 0 }),
        item(4, { restS: 0 }),
        item(5, { restS: 60 }),
      ],
      (exerciseId) => ({ restS: 75, logType: types.get(exerciseId) ?? 'weight_reps' }),
    )
    expect(rests.map(({ itemId, restS }) => [itemId, restS])).toEqual([
      [id(1), 120],
      [id(2), 75],
    ])
  })
})
