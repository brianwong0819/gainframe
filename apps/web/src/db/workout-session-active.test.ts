import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { localDateSchema } from '@gainframe/shared'

import { loadActive } from './load-active'
import { createRepositories, type Repositories } from './repositories'
import { GainframeDb } from './schema'
import { createWeightUnitStore } from './weight-units'
import { createWorkoutSession, type WorkoutSession } from './workout-session'
import type { ActiveWorkoutState } from './workout-session-active'

const BENCH = '00000000-0000-7000-8000-000000000001'
const SQUAT = '00000000-0000-7000-8000-000000000033'
const ROW = '00000000-0000-7000-8000-000000000017'
const ZONE = 'Asia/Kuala_Lumpur'
const DAY_MS = 86_400_000

let db: GainframeDb
let repos: Repositories
let session: WorkoutSession
let clock: Date
let states: (ActiveWorkoutState | null)[]
let stop: () => void

const advance = (ms: number) => {
  clock = new Date(clock.getTime() + ms)
}

// A finished workout with one completed set of each of these exercises.
async function trained(exercises: [id: string, weightKg: number][]) {
  const workout = await session.start(ZONE)
  for (const [exerciseId, weightKg] of exercises) {
    await session.addExercise(workout.id, exerciseId)
    const slot = (await loadActive(session))?.slots.at(-1)
    advance(60_000)
    await repos.workoutSets.update(slot?.sets[0]?.id ?? '', {
      weightKg,
      reps: 8,
      completedAt: clock.toISOString(),
    })
  }
  await session.finish(workout.id)
  advance(DAY_MS)
  return workout
}

const latest = () => states.at(-1)
const slotAt = (index: number) => latest()?.slots[index]
const previousKg = (index: number) => slotAt(index)?.previous.map(({ weightKg }) => weightKg)

// Waits until the watched state is what a new read of the whole log gives.
async function settled() {
  await vi.waitFor(async () => {
    expect(latest()).toEqual(await loadActive(session))
  })
}

let monday: Awaited<ReturnType<typeof trained>>

beforeEach(async () => {
  db = new GainframeDb('test', { indexedDB: new IDBFactory(), IDBKeyRange })
  clock = new Date('2026-11-02T10:00:00.000Z')
  repos = createRepositories(db, () => clock)
  session = createWorkoutSession(db, repos, () => clock)
  monday = await trained([
    [BENCH, 60],
    [BENCH, 50],
    [SQUAT, 100],
  ])
  const today = await session.start(ZONE)
  await session.addExercise(today.id, BENCH)
  states = []
  const subscription = session.active.subscribe({
    next: (state) => states.push(state),
    error: (reason) => {
      throw reason
    },
  })
  stop = () => {
    subscription.unsubscribe()
  }
  await vi.waitFor(() => {
    expect(previousKg(0)).toEqual([60])
  })
})

afterEach(() => {
  stop()
  db.close()
})

// `earlier` is the same array for as long as the earlier log is not read again.
describe('what does not read the earlier log again', () => {
  it('a tap on the weight, a completed set and a set added or removed', async () => {
    const earlier = latest()?.earlier
    const slotId = slotAt(0)?.slot.id ?? ''
    const setId = slotAt(0)?.sets[0]?.id ?? ''

    await session.stepWeight(setId, 2.5, 1, 'kg')
    await settled()
    expect(slotAt(0)?.sets[0]?.weightKg).toBe(62.5)
    expect(latest()?.earlier).toBe(earlier)

    const { id } = await session.addSet(slotId)
    await settled()
    await session.completeSet(setId)
    await settled()
    expect(latest()?.workout.restEndsAt).not.toBeNull()
    await repos.workoutSets.remove(id)
    await settled()
    expect(slotAt(0)?.sets).toHaveLength(1)
    expect(latest()?.earlier).toBe(earlier)
  })

  it('a changed unit, which the suggestions still follow', async () => {
    const earlier = latest()?.earlier
    await createWeightUnitStore(db, repos).set(BENCH, 'lb')
    await settled()
    expect(latest()?.earlier).toBe(earlier)
  })
})

describe('what the earlier log follows', () => {
  it('an exercise added to the workout', async () => {
    await session.addExercise(latest()?.workout.id ?? '', SQUAT)
    await settled()
    expect(previousKg(1)).toEqual([100])
  })

  it('an exercise swapped for another', async () => {
    await session.swapExercise(slotAt(0)?.slot.id ?? '', SQUAT)
    await settled()
    expect(latest()?.slots).toHaveLength(1)
    expect(previousKg(0)).toEqual([100])
  })

  it('a second slot of the same exercise, which takes the second turn', async () => {
    await session.addExercise(latest()?.workout.id ?? '', BENCH)
    await settled()
    expect(previousKg(0)).toEqual([60])
    expect(previousKg(1)).toEqual([50])
    // With the first slot gone the other is the only one again.
    await repos.workoutExercises.remove(slotAt(0)?.slot.id ?? '')
    await settled()
    expect(previousKg(0)).toEqual([60])
  })

  it('an earlier set corrected in History, or deleted', async () => {
    const setId = slotAt(0)?.previous[0]?.id ?? ''
    await repos.workoutSets.update(setId, { weightKg: 70 })
    await settled()
    expect(previousKg(0)).toEqual([70])
    expect(slotAt(0)?.bestKg).toBe(70)
    await repos.workoutSets.remove(setId)
    await settled()
    expect(slotAt(0)?.bestKg).toBe(50)
  })

  it('an earlier workout deleted', async () => {
    await repos.workouts.remove(monday.id)
    await settled()
    expect(previousKg(0)).toEqual([])
  })

  it('an earlier workout pulled from another device', async () => {
    const at = new Date(clock.getTime() - DAY_MS / 2).toISOString()
    // A pull writes rows as they are, without the repositories.
    const [slot] = await db.workoutExercises.where('workoutId').equals(monday.id).toArray()
    const [set] = await db.workoutSets.where('workoutId').equals(monday.id).toArray()
    if (slot === undefined || set === undefined) throw new Error('No earlier workout')
    // IDs on both sides of today's, since a device may make them in any order.
    for (const [head, weightKg] of [
      ['01000000', 72.5],
      ['0fffffff', 75],
    ] as const) {
      const id = (n: number) => `${head}-0000-7000-8000-00000000000${String(n)}`
      await db.transaction('rw', db.workouts, db.workoutExercises, db.workoutSets, async () => {
        await db.workouts.bulkPut([{ ...monday, id: id(1), startedAt: at, endedAt: at }])
        await db.workoutExercises.bulkPut([{ ...slot, id: id(2), workoutId: id(1) }])
        await db.workoutSets.bulkPut([
          { ...set, id: id(3), workoutId: id(1), workoutExerciseId: id(2), weightKg },
        ])
      })
      await settled()
      expect(slotAt(0)?.bestKg).toBe(weightKg)
    }
  })

  it('a lighter week', async () => {
    const day = localDateSchema.parse(monday.localDate)
    await repos.lighterWeeks.create({ startsOn: day, endsOn: day })
    const earlier = latest()?.earlier
    await settled()
    expect(latest()?.earlier).not.toBe(earlier)
  })

  it('the next workout, which reads the one just finished', async () => {
    const setId = slotAt(0)?.sets[0]?.id ?? ''
    await repos.workoutSets.update(setId, { weightKg: 65 })
    await session.completeSet(setId)
    await session.finish(latest()?.workout.id ?? '')
    await vi.waitFor(() => {
      expect(latest()).toBeNull()
    })
    advance(DAY_MS)
    const next = await session.start(ZONE)
    await session.addExercise(next.id, BENCH)
    await session.addExercise(next.id, ROW)
    await settled()
    expect(previousKg(0)).toEqual([65])
    expect(previousKg(1)).toEqual([])
  })
})

it('stops following the log once unsubscribed', async () => {
  stop()
  const count = states.length
  await session.stepWeight(slotAt(0)?.sets[0]?.id ?? '', 2.5, 1, 'kg')
  await repos.workouts.remove(monday.id)
  await loadActive(session)
  expect(states).toHaveLength(count)
})
