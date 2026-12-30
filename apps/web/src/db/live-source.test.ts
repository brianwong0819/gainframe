import { localDateSchema } from '@gainframe/shared'
import { Dexie, liveQuery } from 'dexie'
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { readAgainOnce } from './live-source'
import { createRepositories, type Repositories } from './repositories'
import { GainframeDb } from './schema'

// What WebKit reports for a transaction it aborted while the app was suspended.
const interrupted = () =>
  new DOMException(
    'Attempt to open a cursor in database without an in-progress transaction',
    'UnknownError',
  )

let db: GainframeDb
let repos: Repositories
let subscription: { unsubscribe: () => void } | undefined
let values: number[]
let failures: unknown[]

// `liveQuery` runs only where Dexie finds a global IndexedDB.
const { indexedDB: realIndexedDB } = Dexie.dependencies

beforeEach(async () => {
  const indexedDB = new IDBFactory()
  Dexie.dependencies.indexedDB = indexedDB
  db = new GainframeDb('test', { indexedDB, IDBKeyRange })
  // Opened first: a live query that opens the database reads twice.
  await db.open()
  repos = createRepositories(db)
  values = []
  failures = []
})

afterEach(() => {
  subscription?.unsubscribe()
  db.close()
  Dexie.dependencies.indexedDB = realIndexedDB
})

// Counts the weigh-ins; each read first takes the next of `outcomes`, and
// fails when that is an error.
function follow(outcomes: (Error | null)[]) {
  const read = vi.fn((): Promise<number> => {
    const failure = outcomes.shift() ?? null
    return failure === null ? db.bodyMetrics.count() : Promise.reject(failure)
  })
  subscription = readAgainOnce<number>(liveQuery(read)).subscribe({
    next: (value) => values.push(value),
    error: (reason) => failures.push(reason),
  })
  return read
}

const weighIn = () =>
  repos.bodyMetrics.create({
    measuredAt: '2026-12-30T14:30:00.000Z',
    localDate: localDateSchema.parse('2026-12-30'),
    weightKg: 65,
    bodyFatPct: null,
    skeletalMuscleKg: null,
    fatMassKg: null,
    source: 'manual',
  })

describe('readAgainOnce', () => {
  it('reads again after an interruption and still follows the database', async () => {
    const read = follow([interrupted()])
    await vi.waitFor(() => {
      expect(values).toEqual([0])
    })
    await weighIn()
    await vi.waitFor(() => {
      expect(values).toEqual([0, 1])
    })
    expect(failures).toEqual([])
    // The interrupted subscription is gone: one read for the change, not two.
    expect(read).toHaveBeenCalledTimes(3)
  })

  it('reads again for a later interruption, once a value has arrived', async () => {
    follow([interrupted(), null, interrupted()])
    await vi.waitFor(() => {
      expect(values).toEqual([0])
    })
    await weighIn()
    await vi.waitFor(() => {
      expect(values).toEqual([0, 1])
    })
    expect(failures).toEqual([])
  })

  it('passes on a second interruption in a row', async () => {
    const second = interrupted()
    const read = follow([interrupted(), second])
    await vi.waitFor(() => {
      expect(failures).toEqual([second])
    })
    expect(values).toEqual([])
    expect(read).toHaveBeenCalledTimes(2)
  })

  it('passes on any other failure at once', async () => {
    const fault = new DOMException('Unable to open database file on disk', 'UnknownError')
    const read = follow([fault])
    await vi.waitFor(() => {
      expect(failures).toEqual([fault])
    })
    expect(read).toHaveBeenCalledTimes(1)
  })
})
