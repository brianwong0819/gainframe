import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { createRepositories, type Repositories } from './repositories'
import { GainframeDb } from './schema'
import { createWorkoutSession, type WorkoutSession } from './workout-session'
import { loadWorkoutSummary } from './workout-summary'

const BENCH = '01960000-0000-7000-8000-000000000001'
const SQUAT = '01960000-0000-7000-8000-000000000002'
const ZONE = 'Asia/Kuala_Lumpur'

let db: GainframeDb
let repos: Repositories
let session: WorkoutSession
let clock: Date

beforeEach(() => {
  db = new GainframeDb('test', { indexedDB: new IDBFactory(), IDBKeyRange })
  clock = new Date('2026-11-08T10:00:00.000Z')
  repos = createRepositories(db, () => clock)
  session = createWorkoutSession(db, repos, () => clock)
})

afterEach(() => {
  db.close()
})

function advance(ms: number) {
  clock = new Date(clock.getTime() + ms)
}

const DAY_MS = 86_400_000

// A finished workout with one slot of bench press and these sets; a null weight
// is a set not done.
async function finished(weights: readonly (number | null)[]) {
  const workout = await session.start(ZONE)
  const slot = await session.addExercise(workout.id, BENCH)
  for (let n = 1; n < weights.length; n += 1) await session.addSet(slot.id)
  const sets = await db.workoutSets.where('workoutExerciseId').equals(slot.id).sortBy('position')
  for (const [n, { id }] of sets.entries()) {
    const weightKg = weights[n] ?? null
    if (weightKg === null) continue
    advance(60_000)
    await repos.workoutSets.update(id, { weightKg, reps: 8, completedAt: clock.toISOString() })
  }
  advance(60_000)
  await session.finish(workout.id)
  return { workoutId: workout.id, slotId: slot.id, setIds: sets.map(({ id }) => id) }
}

const summaryOf = async (workoutId: string) => (await loadWorkoutSummary(db, workoutId))?.summary

describe('offerSet', () => {
  it('counts nothing until the set is logged, then keeps the length of the workout', async () => {
    const { workoutId, slotId } = await finished([80, 80])
    const before = await summaryOf(workoutId)
    advance(DAY_MS)
    const { setId } = await session.offerSet(slotId)
    expect(await db.workoutSets.get(setId)).toMatchObject({ weightKg: 80, reps: 8 })
    expect(await summaryOf(workoutId)).toEqual(before)

    await session.logSet(setId)
    expect(await summaryOf(workoutId)).toMatchObject({
      setsDone: 3,
      volumeKg: 1920,
      durationS: before?.durationS,
    })
  })

  it('starts from last time, without the step up a workout in progress suggests', async () => {
    await repos.progressionSettings.create({ enabled: true, topWorkouts: 1 })
    const first = await finished([80])
    await repos.workoutSets.update(first.setIds[0] ?? '', { reps: 12 })
    advance(DAY_MS)
    const { workoutId, slotId } = await finished([null])
    expect(await db.workoutSets.where('workoutExerciseId').equals(slotId).first()).toMatchObject({
      weightKg: 81,
    })
    await repos.workoutExercises.remove(slotId)
    const { setId } = await session.offerExercise(workoutId, BENCH)
    expect(await db.workoutSets.get(setId)).toMatchObject({ weightKg: 80, reps: 12 })
  })

  it('repeats the last set logged, whatever last time was', async () => {
    await finished([80, 80])
    advance(DAY_MS)
    const { slotId } = await finished([70])
    const { setId } = await session.offerSet(slotId)
    expect(await db.workoutSets.get(setId)).toMatchObject({ weightKg: 70, reps: 8 })
  })

  it('offers a planned set that was not ticked before adding one, and leaves it there', async () => {
    const { slotId, setIds } = await finished([80, null])
    const offered = await session.offerSet(slotId)
    expect(offered).toEqual({ setId: setIds[1], madeSetId: null, madeSlotId: null })
    await session.withdrawSet(offered)
    expect(await repos.workoutSets.get(offered.setId)).toBeDefined()
  })

  it('takes a new set out again when it is not logged, and never a logged one', async () => {
    const { slotId } = await finished([80])
    const dropped = await session.offerSet(slotId)
    await session.withdrawSet(dropped)
    expect(await repos.workoutSets.get(dropped.setId)).toBeUndefined()

    const kept = await session.offerSet(slotId)
    await session.logSet(kept.setId)
    await session.withdrawSet(kept)
    expect(await repos.workoutSets.get(kept.setId)).toBeDefined()
  })
})

describe('offerExercise', () => {
  it('adds the exercise at the end, and takes it out when its set is not logged', async () => {
    const { workoutId } = await finished([80])
    const offered = await session.offerExercise(workoutId, SQUAT)
    const slot = await repos.workoutExercises.get(offered.madeSlotId ?? '')
    expect(slot).toMatchObject({ exerciseId: SQUAT, position: 1 })
    await session.withdrawSet(offered)
    expect(await repos.workoutExercises.get(offered.madeSlotId ?? '')).toBeUndefined()
    expect(await repos.workoutSets.get(offered.setId)).toBeUndefined()
  })

  it('fills the slot of an exercise that was skipped, whose sets then share the weight', async () => {
    const { workoutId, setIds } = await finished([null, null, null])
    const offered = await session.offerExercise(workoutId, BENCH)
    expect(offered).toEqual({ setId: setIds[0], madeSetId: null, madeSlotId: null })
    await repos.workoutSets.update(offered.setId, { weightKg: 60 })
    await session.logSet(offered.setId)
    const workout = await repos.workouts.get(workoutId)
    const [first, second, third] = await db.workoutSets.bulkGet(setIds)
    expect(first?.completedAt).toBe(workout?.startedAt)
    expect([second?.weightKg, third?.weightKg]).toEqual([60, 60])
  })
})
