import { describe, expect, it } from 'vitest'

import { latestLive, latestLiveBy } from './live-rows.ts'

const EARLY = '2026-12-01T08:00:00.000Z'
const LATE = '2026-12-02T08:00:00.000Z'

const row = (id: string, key: string, updatedAt: string, deletedAt: string | null = null) => ({
  id,
  key,
  updatedAt,
  deletedAt,
})

describe('latestLiveBy', () => {
  it('keeps the row changed last for each key, whatever the order', () => {
    const rows = [row('b', 'bench', LATE), row('a', 'bench', EARLY), row('c', 'squat', EARLY)]
    const latest = latestLiveBy(rows, ({ key }) => key)
    expect([...latest].map(([key, { id }]) => [key, id])).toEqual([
      ['bench', 'b'],
      ['squat', 'c'],
    ])
  })

  it('counts an older live row when a newer one was deleted', () => {
    const rows = [row('a', 'bench', EARLY), row('b', 'bench', LATE, LATE)]
    expect(latestLiveBy(rows, ({ key }) => key).get('bench')?.id).toBe('a')
  })
})

describe('latestLive', () => {
  it('is the live row changed last, or undefined without one', () => {
    expect(latestLive([row('a', 'x', EARLY), row('b', 'y', LATE)])?.id).toBe('b')
    expect(latestLive([row('a', 'x', EARLY, LATE)])).toBeUndefined()
  })
})
