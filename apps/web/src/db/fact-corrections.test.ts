import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { latestCorrections } from '@gainframe/shared'

import { createFactCorrectionStore } from './fact-corrections'
import { createRepositories, type Repositories } from './repositories'
import { GainframeDb } from './schema'

let db: GainframeDb
let repos: Repositories
let store: ReturnType<typeof createFactCorrectionStore>
let clock: Date

beforeEach(() => {
  db = new GainframeDb('test', { indexedDB: new IDBFactory(), IDBKeyRange })
  clock = new Date('2026-12-21T10:00:00.000Z')
  repos = createRepositories(db, () => clock)
  store = createFactCorrectionStore(db, repos)
})

afterEach(() => {
  db.close()
})

const corrections = async () => latestCorrections(await db.factCorrections.toArray())

describe('fact correction store', () => {
  it('creates a row for a first correction and queues it for sync', async () => {
    await store.set({ fact: 'maintenanceEnergy', kcal: 2600 })
    expect(await corrections()).toEqual({ maintenanceEnergy: { kcal: 2600 } })
    expect(await db.outbox.count()).toBe(1)
  })

  it('updates the same row when the fact is corrected again', async () => {
    await store.set({ fact: 'startTime', hour: 7, minute: 0 })
    clock = new Date('2026-12-21T11:00:00.000Z')
    await store.set({ fact: 'startTime', hour: 19, minute: 30 })
    expect(await db.factCorrections.count()).toBe(1)
    expect(await corrections()).toEqual({ startTime: { hour: 19, minute: 30 } })
  })

  it('hands only the cleared fact back to the rules', async () => {
    await store.set({ fact: 'trainingDays', weekdays: [1, 3, 5] })
    await store.set({ fact: 'maintenanceEnergy', kcal: 2600 })
    await store.clear('trainingDays')
    expect(await corrections()).toEqual({ maintenanceEnergy: { kcal: 2600 } })
    expect(await db.factCorrections.count()).toBe(2)
  })

  it("clears another device's row of the same fact too", async () => {
    await repos.factCorrections.create({ correction: { fact: 'trainingDays', weekdays: [2] } })
    await repos.factCorrections.create({ correction: { fact: 'trainingDays', weekdays: [4] } })
    await store.clear('trainingDays')
    expect(await corrections()).toEqual({})
  })
})
