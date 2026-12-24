import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { clearAllData } from '../../db/clear'
import { createRepositories } from '../../db/repositories'
import { GainframeDb } from '../../db/schema'
import { canLoadDemo, demoLoadedAt, loadDemo } from './load'

const NOW = new Date('2026-12-09T07:20:00.000Z')
const OPTIONS = { now: NOW, timeZone: 'Asia/Kuala_Lumpur', locale: 'zh' } as const

let db: GainframeDb

beforeEach(() => {
  db = new GainframeDb('test', { indexedDB: new IDBFactory(), IDBKeyRange })
})

afterEach(() => {
  db.close()
})

describe('loadDemo', () => {
  it('fills an empty device without queueing anything for backup, and clearing leaves it empty', async () => {
    expect(await canLoadDemo(db)).toBe(true)
    expect(await loadDemo(db, OPTIONS)).toBe(true)

    expect(await db.workouts.count()).toBeGreaterThan(0)
    expect(await db.weeklySummaries.count()).toBeGreaterThan(0)
    expect(await db.outbox.count()).toBe(0)
    expect(await demoLoadedAt(db)).toBe(NOW.toISOString())
    expect(await canLoadDemo(db)).toBe(false)

    await clearAllData(db)
    expect(await demoLoadedAt(db)).toBeNull()
    expect(await canLoadDemo(db)).toBe(true)
  })

  it('leaves a device with records of its own untouched', async () => {
    const repos = createRepositories(db, () => NOW)
    await repos.plans.create({ name: 'Mine', activatedAt: null })

    expect(await loadDemo(db, OPTIONS)).toBe(false)
    expect(await db.workouts.count()).toBe(0)
    expect(await demoLoadedAt(db)).toBeNull()
  })

  it('is not offered to a signed-in device', async () => {
    await db.settings.put({ key: 'authSession', value: '{}' })

    expect(await canLoadDemo(db)).toBe(false)
    expect(await loadDemo(db, OPTIONS)).toBe(false)
  })
})
