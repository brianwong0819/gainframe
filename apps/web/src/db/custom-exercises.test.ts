import { builtInId, type Exercise } from '@gainframe/shared'
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { createBarWeightStore } from './bar-weights'
import { createCustomExerciseStore } from './custom-exercises'
import { type NewRow, createRepositories, type Repositories } from './repositories'
import { GainframeDb } from './schema'
import { createWeightUnitStore } from './weight-units'
import { createWorkoutSession, type WorkoutSession } from './workout-session'

const BENCH = builtInId(1)
const INCLINE = builtInId(2)
const PUSH_UP = builtInId(7)
const ZONE = 'Asia/Kuala_Lumpur'

let db: GainframeDb
let repos: Repositories
let session: WorkoutSession
let store: ReturnType<typeof createCustomExerciseStore>
let clock: Date

beforeEach(() => {
  db = new GainframeDb('test', { indexedDB: new IDBFactory(), IDBKeyRange })
  clock = new Date('2026-11-08T10:00:00.000Z')
  repos = createRepositories(db, () => clock)
  session = createWorkoutSession(db, repos, () => clock)
  store = createCustomExerciseStore(db, repos)
})

afterEach(() => {
  db.close()
})

const copy: NewRow<Exercise> = {
  nameZh: '卧推',
  nameEn: null,
  muscle: 'chest',
  secondaryMuscles: [],
  equipment: 'barbell',
  defaultRestS: 60,
  cues: null,
  logType: 'weight_reps',
}

// A workout with one done set of each exercise, finished unless `open`.
async function workoutOf(exerciseIds: string[], open = false) {
  const workout = await session.start(ZONE)
  for (const exerciseId of exerciseIds) {
    const slot = await session.addExercise(workout.id, exerciseId)
    const [set] = await db.workoutSets.where('workoutExerciseId').equals(slot.id).toArray()
    await repos.workoutSets.update(set?.id ?? '', { weightKg: 60, reps: 8 })
    await session.completeSet(set?.id ?? '')
  }
  clock = new Date(clock.getTime() + 3_600_000)
  if (!open) await session.finish(workout.id)
  return workout
}

async function planOf(exerciseIds: string[], superset: boolean) {
  const plan = await repos.plans.create({ name: 'Plan', activatedAt: clock.toISOString() })
  const day = await repos.planDays.create({ planId: plan.id, name: 'Push', position: 0 })
  for (const [position, exerciseId] of exerciseIds.entries()) {
    await repos.planItems.create({
      planId: plan.id,
      planDayId: day.id,
      exerciseId,
      position,
      supersetGroup: superset ? 0 : null,
      targetSets: 3,
      repsMin: 8,
      repsMax: 12,
      restS: null,
      note: null,
    })
  }
}

const exercisesOf = async (table: 'workoutExercises' | 'workoutSets' | 'planItems') =>
  (await db[table].toArray())
    .filter(({ deletedAt }) => deletedAt === null)
    .toSorted((a, b) => a.position - b.position)
    .map(({ exerciseId }) => exerciseId)

describe('remove', () => {
  it('takes the exercise out of the plans and leaves the workouts as they are', async () => {
    const own = await repos.exercises.create(copy)
    const { id: workoutId } = await workoutOf([own.id])
    await planOf([own.id, BENCH], false)
    expect(await store.usage(own.id)).toEqual({ workouts: 1, planDays: 1 })

    await store.remove(own.id)
    expect(await repos.exercises.get(own.id)).toBeUndefined()
    expect((await db.exercises.get(own.id))?.nameZh).toBe('卧推')
    expect(await exercisesOf('planItems')).toEqual([BENCH])
    expect(await db.workoutSets.where('workoutId').equals(workoutId).toArray()).toMatchObject([
      { exerciseId: own.id, deletedAt: null },
    ])
  })
})

describe('merge', () => {
  it('moves workouts, also the one in progress, and plans, and deletes the copy', async () => {
    const own = await repos.exercises.create(copy)
    await workoutOf([own.id, BENCH])
    const running = await workoutOf([own.id], true)
    await planOf([own.id], false)
    await db.outbox.clear()

    await store.merge(own.id, BENCH)
    expect(await exercisesOf('workoutExercises')).toEqual([BENCH, BENCH, BENCH])
    expect(await exercisesOf('workoutSets')).toEqual([BENCH, BENCH, BENCH])
    expect(await exercisesOf('planItems')).toEqual([BENCH])
    expect(await store.usage(own.id)).toEqual({ workouts: 0, planDays: 0 })
    expect(await repos.exercises.get(own.id)).toBeUndefined()
    // Two slots and two sets, the plan item and the exercise.
    expect(await db.outbox.count()).toBe(6)
    // The workout goes on: its next set repeats the one done.
    const [slot] = await db.workoutExercises.where('workoutId').equals(running.id).toArray()
    expect(await session.addSet(slot?.id ?? '')).toMatchObject({
      exerciseId: BENCH,
      weightKg: 60,
    })
  })

  it('takes the unit and the bar to an exercise never done, not to one with its own past', async () => {
    const units = createWeightUnitStore(db, repos)
    const bars = createBarWeightStore(db, repos)
    const fill = async () => {
      const own = await repos.exercises.create(copy)
      await workoutOf([own.id])
      await units.set(own.id, 'lb')
      await bars.set(own.id, 'lb', () => 35)
      return own.id
    }
    // Planned once and skipped is not done.
    const skipped = await session.start(ZONE)
    await session.addExercise(skipped.id, BENCH)
    await session.finish(skipped.id)
    await store.merge(await fill(), BENCH)
    expect((await units.all()).get(BENCH)).toBe('lb')
    expect((await bars.all()).lb[BENCH]).toBe(35)

    await workoutOf([INCLINE])
    await store.merge(await fill(), INCLINE)
    expect((await units.all()).get(INCLINE)).toBeUndefined()
    expect((await bars.all()).lb[INCLINE]).toBeUndefined()
  })

  it('keeps one rest in a plan superset whose member had another default', async () => {
    const own = await repos.exercises.create(copy)
    const partner = await repos.exercises.create({ ...copy, nameZh: '划船', muscle: 'back' })
    await planOf([own.id, partner.id], true)
    await store.merge(own.id, BENCH)
    const rests = (await db.planItems.toArray()).map(({ restS }) => restS)
    expect(new Set(rests).size).toBe(1)
    expect(rests[0]).toBeGreaterThan(60)
  })

  it('keeps a stalled lift put away', async () => {
    const own = await repos.exercises.create(copy)
    const { localDate } = await workoutOf([own.id])
    await repos.dismissals.create({ card: 'plateau', exerciseId: own.id, localDate })
    await store.merge(own.id, BENCH)
    expect((await db.dismissals.toArray()).map(({ exerciseId }) => exerciseId)).toEqual([BENCH])
  })

  it('writes nothing for an exercise that cannot take the sets, or a second time', async () => {
    const own = await repos.exercises.create(copy)
    await workoutOf([own.id])
    await db.outbox.clear()
    await expect(store.merge(own.id, PUSH_UP)).rejects.toThrow('cannot take the sets')
    expect(await db.outbox.count()).toBe(0)
    expect(await repos.exercises.get(own.id)).toBeDefined()

    await store.merge(own.id, BENCH)
    await expect(store.merge(own.id, BENCH)).rejects.toThrow('cannot take the sets')
  })
})
