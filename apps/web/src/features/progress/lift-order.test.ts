import { describe, expect, it } from 'vitest'

import { compareLifts } from './lift-order'

const lift = (name: string, recent: number, stalled = false, dates = ['2026-12-01']) => ({
  name,
  recent,
  stalled: stalled ? { weeks: 4 } : null,
  points: dates.map((localDate) => ({ localDate })),
})
const names = (lifts: ReturnType<typeof lift>[]) =>
  lifts.toSorted(compareLifts).map(({ name }) => name)

describe('compareLifts', () => {
  it('puts stalled lifts first, the most trained of them leading', () => {
    expect(
      names([lift('squat', 24), lift('curl', 4, true), lift('row', 20), lift('bench', 8, true)]),
    ).toEqual(['bench', 'curl', 'squat', 'row'])
  })

  it('goes by training alone when nothing has stalled', () => {
    expect(
      names([
        lift('old', 8, false, ['2026-11-20']),
        lift('latest', 8, false, ['2026-12-02']),
        lift('longer', 8, false, ['2026-11-01', '2026-11-08']),
        lift('most', 12),
      ]),
    ).toEqual(['most', 'longer', 'latest', 'old'])
  })
})
