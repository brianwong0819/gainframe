import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { createLighterWeekStore } from './lighter-weeks'
import { createRepositories, type Repositories } from './repositories'
import { GainframeDb } from './schema'
import { createWorkoutSession, type WorkoutSession } from './workout-session'

const ZONE = 'Asia/Kuala_Lumpur'

let db: GainframeDb
let repos: Repositories
let store: ReturnType<typeof createLighterWeekStore>
let session: WorkoutSession
let clock: Date

beforeEach(() => {
  db = new GainframeDb('test', { indexedDB: new IDBFactory(), IDBKeyRange })
  clock = new Date('2026-12-22T10:00:00.000Z')
  repos = createRepositories(db, () => clock)
  store = createLighterWeekStore(db, repos, () => clock)
  session = createWorkoutSession(db, repos, () => clock)
})

afterEach(() => {
  db.close()
})

const nextDays = (days: number) => {
  clock = new Date(clock.getTime() + days * 86_400_000)
}
const train = async () => session.finish((await session.start(ZONE)).id)
const weeks = async () =>
  (await db.lighterWeeks.toArray())
    .filter(({ deletedAt }) => deletedAt === null)
    .map(({ startsOn, endsOn }) => [startsOn, endsOn])

describe('lighter week store', () => {
  it('starts one week, queued for sync, however often it is tapped', async () => {
    await store.start(ZONE)
    await store.start(ZONE)
    expect(await weeks()).toEqual([['2026-12-22', '2026-12-28']])
    expect(await db.outbox.count()).toBe(1)
  })

  it('starts tomorrow after a workout today, but not after a deleted one', async () => {
    const workout = await session.start(ZONE)
    await store.start(ZONE)
    expect(await weeks()).toEqual([['2026-12-23', '2026-12-29']])
    await store.stop(ZONE)
    await repos.workouts.remove(workout.id)
    await store.start(ZONE)
    expect(await weeks()).toEqual([['2026-12-22', '2026-12-28']])
  })

  it('names beforehand the days it would cover', async () => {
    expect(await store.next(ZONE)).toEqual({ startsOn: '2026-12-22', endsOn: '2026-12-28' })
    await train()
    expect(await store.next(ZONE)).toEqual({ startsOn: '2026-12-23', endsOn: '2026-12-29' })
    expect(await weeks()).toEqual([])
  })

  it('is taken back whole when stopped before any workout', async () => {
    await store.start(ZONE)
    nextDays(2)
    await store.stop(ZONE)
    expect(await weeks()).toEqual([])
  })

  it('keeps the days already trained when stopped early', async () => {
    await store.start(ZONE)
    await train()
    nextDays(2)
    await store.stop(ZONE)
    expect(await weeks()).toEqual([['2026-12-22', '2026-12-23']])
  })

  it('ends today when today was already a lighter workout', async () => {
    await store.start(ZONE)
    nextDays(2)
    await train()
    await store.stop(ZONE)
    expect(await weeks()).toEqual([['2026-12-22', '2026-12-24']])
  })

  it('leaves a week that is over as it was', async () => {
    await store.start(ZONE)
    await train()
    nextDays(7)
    await store.stop(ZONE)
    expect(await weeks()).toEqual([['2026-12-22', '2026-12-28']])
  })
})
