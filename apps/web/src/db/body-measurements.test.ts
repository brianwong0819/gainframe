import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { localDateSchema, measurementHistory } from '@gainframe/shared'

import { deleteMeasurement, saveMeasurements } from './body-measurements'
import { createRepositories } from './repositories'
import { GainframeDb } from './schema'

let db: GainframeDb
let repos: ReturnType<typeof createRepositories>

beforeEach(() => {
  db = new GainframeDb('test', { indexedDB: new IDBFactory(), IDBKeyRange })
  repos = createRepositories(db, () => new Date('2026-12-22T00:00:00.000Z'))
})

afterEach(() => {
  db.close()
})

const timeZone = 'Asia/Kuala_Lumpur'
const history = async () => measurementHistory(await db.bodyMeasurements.toArray())

describe('saveMeasurements', () => {
  it('stores one row per site for the local day, each queued for sync', async () => {
    await saveMeasurements(db, repos, {
      valuesCm: { leftArm: 34.2, waist: 74 },
      measuredAt: '2026-12-21T23:30:00.000Z',
      timeZone,
    })
    const rows = await db.bodyMeasurements.toArray()
    expect(rows.map(({ localDate }) => localDate)).toEqual(['2026-12-22', '2026-12-22'])
    expect((await history()).map(({ site }) => site)).toEqual(['leftArm', 'waist'])
    expect(await db.outbox.count()).toBe(2)
  })

  it('corrects a site measured again the same day and leaves the others alone', async () => {
    await saveMeasurements(db, repos, {
      valuesCm: { leftArm: 43.2, waist: 74 },
      measuredAt: '2026-12-22T01:00:00.000Z',
      timeZone,
    })
    await saveMeasurements(db, repos, {
      valuesCm: { leftArm: 34.2 },
      measuredAt: '2026-12-22T02:00:00.000Z',
      timeZone,
    })
    expect(await db.bodyMeasurements.count()).toBe(2)
    expect((await history()).map(({ latest }) => latest.valueCm)).toEqual([34.2, 74])
  })

  it('stores nothing when one value is out of range', async () => {
    await expect(
      saveMeasurements(db, repos, {
        valuesCm: { leftArm: 34.2, waist: 740 },
        measuredAt: '2026-12-22T01:00:00.000Z',
        timeZone,
      }),
    ).rejects.toThrow()
    expect(await db.bodyMeasurements.count()).toBe(0)
    expect(await db.outbox.count()).toBe(0)
  })
})

describe('deleteMeasurement', () => {
  it("deletes both devices' rows of the day and nothing else", async () => {
    const localDate = localDateSchema.parse('2026-12-22')
    const measuredAt = '2026-12-22T01:00:00.000Z'
    const row = { localDate, measuredAt }
    await repos.bodyMeasurements.create({ ...row, site: 'leftArm', valueCm: 34 })
    await repos.bodyMeasurements.create({ ...row, site: 'leftArm', valueCm: 34.5 })
    await repos.bodyMeasurements.create({ ...row, site: 'waist', valueCm: 74 })
    await deleteMeasurement(db, repos, { site: 'leftArm', localDate })
    expect((await history()).map(({ site }) => site)).toEqual(['waist'])
  })
})
