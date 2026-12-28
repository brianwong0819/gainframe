import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { createRepositories, type Repositories } from './repositories'
import { GainframeDb } from './schema'
import { createWeightGoalStore } from './weight-goals'

let db: GainframeDb
let repos: Repositories
let store: ReturnType<typeof createWeightGoalStore>

beforeEach(() => {
  db = new GainframeDb('test', { indexedDB: new IDBFactory(), IDBKeyRange })
  repos = createRepositories(db)
  store = createWeightGoalStore(db, repos)
})

afterEach(() => {
  db.close()
})

describe('the goal weight', () => {
  it('is one row, queued for backup, that a new goal changes', async () => {
    expect(await store.get()).toBeNull()
    await store.set({ goalKg: 70, startKg: 64.1 })
    await store.set({ goalKg: 72, startKg: 66 })
    expect(await store.get()).toMatchObject({ goalKg: 72, startKg: 66 })
    expect(await db.weightGoals.count()).toBe(1)
    expect((await db.outbox.toArray()).map(({ table }) => table)).toEqual([
      'weightGoals',
      'weightGoals',
    ])
  })

  it('keeps its start when the same goal is saved again', async () => {
    await store.set({ goalKg: 70, startKg: 64.1 })
    await store.set({ goalKg: 70, startKg: 66 })
    expect(await store.get()).toMatchObject({ startKg: 64.1 })
    expect(await db.outbox.count()).toBe(1)
  })

  it('starts anew when the same goal now lies below the weight', async () => {
    await store.set({ goalKg: 70, startKg: 60 })
    await store.set({ goalKg: 70, startKg: 75 })
    expect(await store.get()).toMatchObject({ goalKg: 70, startKg: 75 })
  })

  it('is gone once removed, also when two devices had set one each', async () => {
    await repos.weightGoals.create({ goalKg: 68, startKg: 64 })
    await repos.weightGoals.create({ goalKg: 70, startKg: 64 })
    await store.remove()
    expect(await store.get()).toBeNull()
    await store.set({ goalKg: 71, startKg: 65 })
    expect(await store.get()).toMatchObject({ goalKg: 71, startKg: 65 })
  })
})
