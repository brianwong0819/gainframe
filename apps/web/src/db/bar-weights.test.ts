import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { createBarWeightStore } from './bar-weights'
import { createRepositories } from './repositories'
import { GainframeDb } from './schema'

const CURL = '00000000-0000-7000-8000-000000000106'

let db: GainframeDb
let store: ReturnType<typeof createBarWeightStore>

beforeEach(() => {
  db = new GainframeDb('test', { indexedDB: new IDBFactory(), IDBKeyRange })
  store = createBarWeightStore(db, createRepositories(db))
})

afterEach(() => {
  db.close()
})

describe('bar weights', () => {
  it('keeps one row per exercise and unit, queued for backup', async () => {
    await store.set(CURL, 'kg', () => 8)
    await store.set(CURL, 'kg', () => 7)
    await store.set(CURL, 'lb', () => 15)
    expect(await store.all()).toEqual({ kg: { [CURL]: 7 }, lb: { [CURL]: 15 } })
    expect(await db.exerciseBars.count()).toBe(2)
    expect(new Set((await db.outbox.toArray()).map(({ table }) => table))).toEqual(
      new Set(['exerciseBars']),
    )
  })

  it('counts every one of several quick steps', async () => {
    const heavier = () => store.set(CURL, 'kg', (stored) => (stored ?? 10) + 1)
    await Promise.all([heavier(), heavier(), heavier()])
    expect((await store.all()).kg).toEqual({ [CURL]: 13 })
  })

  it('writes nothing when the weight stays the same', async () => {
    await store.set(CURL, 'kg', () => 8)
    await db.outbox.clear()
    await store.set(CURL, 'kg', (stored) => stored ?? 0)
    expect(await db.outbox.count()).toBe(0)
  })
})
