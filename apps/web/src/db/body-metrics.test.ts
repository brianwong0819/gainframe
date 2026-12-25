import { localDateSchema } from '@gainframe/shared'
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { deleteWeighIn, liveBodyMetrics, saveWeighIn } from './body-metrics'
import { applyEstimate, latestBodyMetric } from './profile'
import { createRepositories } from './repositories'
import { GainframeDb } from './schema'

let db: GainframeDb
let repos: ReturnType<typeof createRepositories>

beforeEach(() => {
  db = new GainframeDb('test', { indexedDB: new IDBFactory(), IDBKeyRange })
  repos = createRepositories(db, () => new Date('2026-11-24T00:00:00.000Z'))
})

afterEach(() => {
  db.close()
})

const weightOnly = { bodyFatPct: null, skeletalMuscleKg: null }
const timeZone = 'Asia/Kuala_Lumpur'

const day = (text: string) => localDateSchema.parse(text)

// Saves a weight as the sheet does on the morning of 24 November.
const save = (
  localDate: string,
  weightKg: number,
  { now = '2026-11-24T00:30:00.000Z', scan = weightOnly }: { now?: string; scan?: Scan } = {},
) => saveWeighIn(db, repos, { localDate: day(localDate), weightKg, ...scan, now, timeZone })

interface Scan {
  bodyFatPct: number | null
  skeletalMuscleKg: number | null
}

// A row another device or the target calculator wrote.
const put = (localDate: string, weightKg: number, time: string, scan: Scan = weightOnly) =>
  repos.bodyMetrics.create({
    measuredAt: `${localDate}T${time}:00.000Z`,
    localDate: day(localDate),
    weightKg,
    ...scan,
    fatMassKg: null,
    source: 'manual',
  })

const stored = async () =>
  (await liveBodyMetrics(db)).map(({ localDate, weightKg, bodyFatPct }) => [
    localDate,
    weightKg,
    bodyFatPct,
  ])

describe('saveWeighIn', () => {
  it('stores the weigh-in of today at this moment, with an outbox entry', async () => {
    const now = '2026-11-23T23:30:00.000Z'
    const saved = await save('2026-11-24', 62.4, { now })
    expect(saved).toMatchObject({ localDate: '2026-11-24', measuredAt: now, source: 'manual' })
    expect(await db.outbox.count()).toBe(1)
  })

  it('corrects the same day instead of adding a second row', async () => {
    await save('2026-11-24', 62.4)
    const now = '2026-11-24T01:00:00.000Z'
    const scan = { bodyFatPct: 14.2, skeletalMuscleKg: 29.5 }
    expect(await save('2026-11-24', 62.1, { now, scan })).toMatchObject({ measuredAt: now })
    await save('2026-11-25', 62.6, { now: '2026-11-25T00:30:00.000Z' })
    expect(await stored()).toEqual([
      ['2026-11-24', 62.1, 14.2],
      ['2026-11-25', 62.6, null],
    ])
  })

  it('corrects an earlier day and keeps the time it was measured at', async () => {
    const { id } = await put('2026-11-20', 54, '02:00')
    await put('2026-11-23', 64.2, '02:00')
    expect(await save('2026-11-20', 64)).toMatchObject({
      id,
      weightKg: 64,
      measuredAt: '2026-11-20T02:00:00.000Z',
    })
    expect(await stored()).toEqual([
      ['2026-11-20', 64, null],
      ['2026-11-23', 64.2, null],
    ])
  })

  it('adds an earlier day at its noon, in order with the days around it', async () => {
    await put('2026-11-21', 64.1, '15:59')
    await put('2026-11-23', 64.3, '00:00')
    expect(await save('2026-11-22', 64.2)).toMatchObject({
      localDate: '2026-11-22',
      measuredAt: '2026-11-22T04:00:00.000Z',
    })
    expect((await stored()).map(([localDate]) => localDate)).toEqual([
      '2026-11-21',
      '2026-11-22',
      '2026-11-23',
    ])
  })

  it('leaves one row when two devices each wrote one for the day', async () => {
    await put('2026-11-20', 54, '00:00', { bodyFatPct: 15, skeletalMuscleKg: 28 })
    await put('2026-11-20', 55, '01:00')
    await save('2026-11-20', 64, { scan: { bodyFatPct: 15, skeletalMuscleKg: 28 } })
    expect(await stored()).toEqual([['2026-11-20', 64, 15]])
  })
})

describe('deleteWeighIn', () => {
  it('deletes every row of the day, and the day before becomes the latest', async () => {
    await put('2026-11-19', 63.9, '00:00')
    await put('2026-11-20', 54, '00:00')
    await put('2026-11-20', 55, '01:00')
    await deleteWeighIn(db, repos, day('2026-11-20'))
    expect(await stored()).toEqual([['2026-11-19', 63.9, null]])
    // The one that protein per kg and the target calculator read.
    expect(await latestBodyMetric(db)).toMatchObject({ weightKg: 63.9 })
    // Soft, so that the other devices learn of it.
    expect(await db.bodyMetrics.count()).toBe(3)
  })

  it('leaves none when the only weigh-in, from the target calculator, is deleted', async () => {
    await applyEstimate(db, repos, {
      answers: {
        sex: 'male',
        birthYear: 2000,
        heightCm: 175,
        weightKg: 56,
        activityLevel: 'light',
        phase: 'bulk',
      },
      targets: { proteinG: 110, proteinGPerKg: 2, kcal: 2600 },
      measuredAt: '2026-11-24T00:00:00.000Z',
      timeZone,
    })
    await deleteWeighIn(db, repos, day('2026-11-24'))
    expect(await stored()).toEqual([])
  })
})
