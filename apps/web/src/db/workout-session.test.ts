import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { fromKg, localDateSchema, toKg } from '@gainframe/shared'

import { createProgressionSettingStore } from './progression-settings'
import { createRepositories, type Repositories } from './repositories'
import { GainframeDb } from './schema'
import { createWeightStepStore } from './weight-steps'
import { createWeightUnitStore } from './weight-units'
import { loadActive } from './load-active'
import { createWorkoutSession, type WorkoutSession } from './workout-session'

const BENCH = '01960000-0000-7000-8000-000000000001'
const SQUAT = '01960000-0000-7000-8000-000000000002'
const ZONE = 'Asia/Kuala_Lumpur'

let db: GainframeDb
let repos: Repositories
let session: WorkoutSession
let progressionSettings: ReturnType<typeof createProgressionSettingStore>
let clock: Date

beforeEach(() => {
  db = new GainframeDb('test', { indexedDB: new IDBFactory(), IDBKeyRange })
  clock = new Date('2026-11-08T10:00:00.000Z')
  repos = createRepositories(db, () => clock)
  session = createWorkoutSession(db, repos, () => clock)
  progressionSettings = createProgressionSettingStore(db, repos)
})

afterEach(() => {
  db.close()
})

function advance(ms: number) {
  clock = new Date(clock.getTime() + ms)
}

async function complete(setId: string, weightKg: number, reps: number) {
  advance(60_000)
  return repos.workoutSets.update(setId, {
    weightKg,
    reps,
    completedAt: clock.toISOString(),
  })
}

describe('start', () => {
  it("starts an empty workout on the user's local date", async () => {
    clock = new Date('2026-11-08T17:30:00.000Z')
    const workout = await session.start(ZONE)
    expect(workout).toMatchObject({ endedAt: null, planDayId: null, localDate: '2026-11-09' })
    expect(await session.findActive()).toEqual(workout)
  })

  it('resumes the workout in progress instead of starting a second one', async () => {
    const first = await session.start(ZONE)
    advance(1000)
    expect(await session.start(ZONE)).toEqual(first)
    expect(await db.workouts.count()).toBe(1)
  })

  it('starts a new workout once the last one has finished', async () => {
    const first = await session.start(ZONE)
    advance(1000)
    await session.finish(first.id)
    expect(await session.findActive()).toBeUndefined()
    const second = await session.start(ZONE)
    expect(second.id).not.toBe(first.id)
  })

  it('ignores a deleted unfinished workout', async () => {
    const first = await session.start(ZONE)
    await repos.workouts.remove(first.id)
    expect(await session.findActive()).toBeUndefined()
  })
})

describe('loadActive', () => {
  it('is null when no workout is open', async () => {
    expect(await loadActive(session)).toBeNull()
  })

  it("lists live slots and sets in order, with last time's sets", async () => {
    const monday = await session.start(ZONE)
    const old = await session.addExercise(monday.id, BENCH)
    const [oldSet] = await db.workoutSets.where('workoutExerciseId').equals(old.id).toArray()
    await complete(oldSet?.id ?? '', 60, 8)
    await session.finish(monday.id)

    advance(86_400_000)
    const workout = await session.start(ZONE)
    const bench = await session.addExercise(workout.id, BENCH)
    const removed = await session.addExercise(workout.id, SQUAT)
    await repos.workoutExercises.remove(removed.id)
    const second = await session.addSet(bench.id)

    const state = await loadActive(session)
    expect(state?.workout.id).toBe(workout.id)
    expect(state?.slots.map(({ slot }) => slot.id)).toEqual([bench.id])
    expect(state?.slots[0]?.sets.map((set) => set.position)).toEqual([0, second.position])
    expect(state?.slots[0]?.previous.map((set) => set.id)).toEqual([oldSet?.id])
  })
})

describe('addExercise and addSet', () => {
  it('appends slots in order, each with one planned set', async () => {
    const workout = await session.start(ZONE)
    const bench = await session.addExercise(workout.id, BENCH)
    const squat = await session.addExercise(workout.id, SQUAT)
    expect([bench.position, squat.position]).toEqual([0, 1])

    const sets = await db.workoutSets.where('workoutExerciseId').equals(bench.id).toArray()
    expect(sets).toHaveLength(1)
    expect(sets[0]).toMatchObject({
      workoutId: workout.id,
      exerciseId: BENCH,
      position: 0,
      kind: 'working',
      weightKg: 0,
      reps: 8,
      completedAt: null,
    })
  })

  it("prefills each set from last time's set with the same index", async () => {
    const monday = await session.start(ZONE)
    const slot = await session.addExercise(monday.id, BENCH)
    const [first] = await db.workoutSets.where('workoutExerciseId').equals(slot.id).toArray()
    await complete(first?.id ?? '', 60, 8)
    const second = await session.addSet(slot.id)
    await complete(second.id, 62.5, 6)
    await session.finish(monday.id)

    advance(86_400_000)
    const thursday = await session.start(ZONE)
    const today = await session.addExercise(thursday.id, BENCH)
    const sets = [
      ...(await db.workoutSets.where('workoutExerciseId').equals(today.id).toArray()),
      await session.addSet(today.id),
      await session.addSet(today.id),
    ]
    expect(sets.map((set) => [set.position, set.weightKg, set.reps])).toEqual([
      [0, 60, 8],
      [1, 62.5, 6],
      [2, 62.5, 6],
    ])
  })

  it('does not reuse the position of a deleted set', async () => {
    const workout = await session.start(ZONE)
    const slot = await session.addExercise(workout.id, BENCH)
    const second = await session.addSet(slot.id)
    await repos.workoutSets.remove(second.id)
    expect((await session.addSet(slot.id)).position).toBe(2)
  })

  it('records every write in the outbox', async () => {
    const workout = await session.start(ZONE)
    const slot = await session.addExercise(workout.id, BENCH)
    const rows = (await db.outbox.toArray()).map(({ table, rowId }) => ({ table, rowId }))
    expect(rows.slice(0, 2)).toEqual([
      { table: 'workouts', rowId: workout.id },
      { table: 'workoutExercises', rowId: slot.id },
    ])
    expect(rows[2]?.table).toBe('workoutSets')
  })

  it('rejects a slot that was deleted', async () => {
    const workout = await session.start(ZONE)
    const slot = await session.addExercise(workout.id, BENCH)
    await repos.workoutExercises.remove(slot.id)
    await expect(session.addSet(slot.id)).rejects.toThrow('No exercise slot')
  })
})

describe('stepWeight and stepReps', () => {
  async function firstSetId() {
    const workout = await session.start(ZONE)
    const slot = await session.addExercise(workout.id, BENCH)
    const [set] = await db.workoutSets.where('workoutExerciseId').equals(slot.id).toArray()
    return set?.id ?? ''
  }

  it('applies quick taps to the stored value and stops at 0', async () => {
    const id = await firstSetId()
    await Promise.all([1, 2, 3].map(() => session.stepWeight(id, 2.5, 1, 'kg')))
    expect((await repos.workoutSets.get(id))?.weightKg).toBe(7.5)
    await session.stepReps(id, -20)
    expect((await repos.workoutSets.get(id))?.reps).toBe(0)
    for (let tap = 0; tap < 4; tap += 1) await session.stepWeight(id, 2.5, -1, 'kg')
    expect((await repos.workoutSets.get(id))?.weightKg).toBe(0)
  })

  it('steps in whole pounds when the weight is shown in pounds', async () => {
    const id = await firstSetId()
    await repos.workoutSets.update(id, { weightKg: toKg(45, 'lb') })
    for (let tap = 0; tap < 20; tap += 1) await session.stepWeight(id, 5, 1, 'lb')
    const weightKg = (await repos.workoutSets.get(id))?.weightKg ?? 0
    expect(fromKg(weightKg, 'lb')).toBe(145)
    expect(weightKg).toBe(65.77)
  })

  it('lands a weight converted from pounds on the kg grid', async () => {
    const id = await firstSetId()
    await repos.workoutSets.update(id, { weightKg: toKg(10, 'lb') })
    await session.stepWeight(id, 2.5, 1, 'kg')
    expect((await repos.workoutSets.get(id))?.weightKg).toBe(5)
    await repos.workoutSets.update(id, { weightKg: toKg(10, 'lb') })
    await session.stepWeight(id, 2.5, -1, 'kg')
    expect((await repos.workoutSets.get(id))?.weightKg).toBe(2.5)
  })
})

describe('setWeight', () => {
  it("moves a done set's later sets that are still at its old weight", async () => {
    const workout = await session.start(ZONE)
    const slot = await session.addExercise(workout.id, BENCH)
    const [first] = await db.workoutSets.where('workoutExerciseId').equals(slot.id).toArray()
    const second = await session.addSet(slot.id)
    const third = await session.addSet(slot.id)
    for (const { id } of [second, third]) await repos.workoutSets.update(id, { weightKg: 36.25 })
    await repos.workoutSets.update(third.id, { weightKg: 40 })
    await complete(first?.id ?? '', 36.25, 8)

    await session.setWeight(first?.id ?? '', 38.75)
    expect((await repos.workoutSets.get(first?.id ?? ''))?.weightKg).toBe(38.75)
    expect((await repos.workoutSets.get(second.id))?.weightKg).toBe(38.75)
    expect((await repos.workoutSets.get(third.id))?.weightKg).toBe(40)

    await session.stepWeight(first?.id ?? '', 2.5, 1, 'kg')
    expect((await repos.workoutSets.get(second.id))?.weightKg).toBe(40)
  })

  it('leaves later sets alone while the edited set is not done', async () => {
    const workout = await session.start(ZONE)
    const slot = await session.addExercise(workout.id, BENCH)
    const [first] = await db.workoutSets.where('workoutExerciseId').equals(slot.id).toArray()
    const second = await session.addSet(slot.id)
    await session.setWeight(first?.id ?? '', 50)
    expect((await repos.workoutSets.get(second.id))?.weightKg).toBe(second.weightKg)
  })
})

describe('startFromPlanDay', () => {
  async function pushDay() {
    const plan = await repos.plans.create({ name: 'Push Pull Legs', activatedAt: null })
    const day = await repos.planDays.create({ planId: plan.id, name: 'Push', position: 0 })
    const item = (exerciseId: string, position: number, targetSets: number, restS: number | null) =>
      repos.planItems.create({
        planId: plan.id,
        planDayId: day.id,
        exerciseId,
        position,
        supersetGroup: null,
        targetSets,
        repsMin: 8,
        repsMax: 12,
        restS,
        note: restS === null ? null : 'Seat at notch 4',
      })
    await item(SQUAT, 1, 2, null)
    await item(BENCH, 0, 3, 150)
    return day
  }

  it("lays out the day's exercises in order with their target sets, range and rest", async () => {
    const day = await pushDay()
    const workout = await session.startFromPlanDay(day.id, ZONE)
    expect(workout.planDayId).toBe(day.id)

    const state = await loadActive(session)
    expect(state?.slots.map(({ slot }) => [slot.exerciseId, slot.restS])).toEqual([
      [BENCH, 150],
      [SQUAT, null],
    ])
    expect(state?.slots[0]?.slot).toMatchObject({ repsMin: 8, repsMax: 12, note: null })
    // The plan's note is copied; the workout's own note starts empty.
    expect(state?.slots.map(({ slot }) => slot.planNote)).toEqual(['Seat at notch 4', null])
    expect(state?.slots.map(({ sets }) => sets.length)).toEqual([3, 2])
    // Never done before: the default weight, and the low end of the rep range.
    expect(state?.slots[0]?.sets.map((set) => [set.weightKg, set.reps])).toEqual([
      [0, 8],
      [0, 8],
      [0, 8],
    ])
  })

  it("prefills last time's weights and reps and shows the best weight of earlier workouts", async () => {
    const day = await pushDay()
    const first = await session.startFromPlanDay(day.id, ZONE)
    const firstState = await loadActive(session)
    const [heavy, light] = firstState?.slots[0]?.sets ?? []
    if (heavy === undefined || light === undefined) throw new Error('No sets')
    await complete(heavy.id, 70, 9)
    await complete(light.id, 65, 11)
    await session.finish(first.id)

    advance(86_400_000)
    await session.startFromPlanDay(day.id, ZONE)
    const state = await loadActive(session)
    // The third set had no match last time, so it repeats the last one.
    expect(state?.slots[0]?.sets.map((set) => [set.weightKg, set.reps])).toEqual([
      [70, 9],
      [65, 11],
      [65, 11],
    ])
    expect(state?.slots[0]?.bestKg).toBe(70)
    expect(state?.slots[1]?.bestKg).toBeNull()
  })

  it("carries a completed set's weight to the later sets that have none yet", async () => {
    const day = await pushDay()
    const first = await session.startFromPlanDay(day.id, ZONE)
    const [one, two, three] = (await loadActive(session))?.slots[0]?.sets ?? []
    if (one === undefined || two === undefined || three === undefined) throw new Error('No sets')
    await repos.workoutSets.update(one.id, { weightKg: 70 })
    await session.completeSet(one.id)
    const weights = async () =>
      (await loadActive(session))?.slots[0]?.sets.map((set) => set.weightKg)
    expect(await weights()).toEqual([70, 70, 70])

    // A lighter second set leaves the third as it is: it has a weight now.
    await repos.workoutSets.update(two.id, { weightKg: 65 })
    await session.completeSet(two.id)
    expect(await weights()).toEqual([70, 65, 70])
    // The other exercise of the day is untouched.
    expect((await loadActive(session))?.slots[1]?.sets.map((set) => set.weightKg)).toEqual([0, 0])
    await session.finish(first.id)
  })

  it('resumes the workout in progress instead of starting a second one', async () => {
    const first = await session.start(ZONE)
    advance(1000)
    expect(await session.start(ZONE)).toEqual(first)
    expect(await db.workouts.count()).toBe(1)
  })

  it('starts a new workout once the last one has finished', async () => {
    const first = await session.start(ZONE)
    advance(1000)
    await session.finish(first.id)
    expect(await session.findActive()).toBeUndefined()
    const second = await session.start(ZONE)
    expect(second.id).not.toBe(first.id)
  })

  it('ignores a deleted unfinished workout', async () => {
    const first = await session.start(ZONE)
    await repos.workouts.remove(first.id)
    expect(await session.findActive()).toBeUndefined()
  })
})

describe('loadActive', () => {
  it('is null when no workout is open', async () => {
    expect(await loadActive(session)).toBeNull()
  })

  it("lists live slots and sets in order, with last time's sets", async () => {
    const monday = await session.start(ZONE)
    const old = await session.addExercise(monday.id, BENCH)
    const [oldSet] = await db.workoutSets.where('workoutExerciseId').equals(old.id).toArray()
    await complete(oldSet?.id ?? '', 60, 8)
    await session.finish(monday.id)

    advance(86_400_000)
    const workout = await session.start(ZONE)
    const bench = await session.addExercise(workout.id, BENCH)
    const removed = await session.addExercise(workout.id, SQUAT)
    await repos.workoutExercises.remove(removed.id)
    const second = await session.addSet(bench.id)

    const state = await loadActive(session)
    expect(state?.workout.id).toBe(workout.id)
    expect(state?.slots.map(({ slot }) => slot.id)).toEqual([bench.id])
    expect(state?.slots[0]?.sets.map((set) => set.position)).toEqual([0, second.position])
    expect(state?.slots[0]?.previous.map((set) => set.id)).toEqual([oldSet?.id])
  })
})

describe('addExercise and addSet', () => {
  it('appends slots in order, each with one planned set', async () => {
    const workout = await session.start(ZONE)
    const bench = await session.addExercise(workout.id, BENCH)
    const squat = await session.addExercise(workout.id, SQUAT)
    expect([bench.position, squat.position]).toEqual([0, 1])

    const sets = await db.workoutSets.where('workoutExerciseId').equals(bench.id).toArray()
    expect(sets).toHaveLength(1)
    expect(sets[0]).toMatchObject({
      workoutId: workout.id,
      exerciseId: BENCH,
      position: 0,
      kind: 'working',
      weightKg: 0,
      reps: 8,
      completedAt: null,
    })
  })

  it("prefills each set from last time's set with the same index", async () => {
    const monday = await session.start(ZONE)
    const slot = await session.addExercise(monday.id, BENCH)
    const [first] = await db.workoutSets.where('workoutExerciseId').equals(slot.id).toArray()
    await complete(first?.id ?? '', 60, 8)
    const second = await session.addSet(slot.id)
    await complete(second.id, 62.5, 6)
    await session.finish(monday.id)

    advance(86_400_000)
    const thursday = await session.start(ZONE)
    const today = await session.addExercise(thursday.id, BENCH)
    const sets = [
      ...(await db.workoutSets.where('workoutExerciseId').equals(today.id).toArray()),
      await session.addSet(today.id),
      await session.addSet(today.id),
    ]
    expect(sets.map((set) => [set.position, set.weightKg, set.reps])).toEqual([
      [0, 60, 8],
      [1, 62.5, 6],
      [2, 62.5, 6],
    ])
  })

  it('does not reuse the position of a deleted set', async () => {
    const workout = await session.start(ZONE)
    const slot = await session.addExercise(workout.id, BENCH)
    const second = await session.addSet(slot.id)
    await repos.workoutSets.remove(second.id)
    expect((await session.addSet(slot.id)).position).toBe(2)
  })

  it('records every write in the outbox', async () => {
    const workout = await session.start(ZONE)
    const slot = await session.addExercise(workout.id, BENCH)
    const rows = (await db.outbox.toArray()).map(({ table, rowId }) => ({ table, rowId }))
    expect(rows.slice(0, 2)).toEqual([
      { table: 'workouts', rowId: workout.id },
      { table: 'workoutExercises', rowId: slot.id },
    ])
    expect(rows[2]?.table).toBe('workoutSets')
  })

  it('rejects a slot that was deleted', async () => {
    const workout = await session.start(ZONE)
    const slot = await session.addExercise(workout.id, BENCH)
    await repos.workoutExercises.remove(slot.id)
    await expect(session.addSet(slot.id)).rejects.toThrow('No exercise slot')
  })
})

describe('stepWeight and stepReps', () => {
  async function firstSetId() {
    const workout = await session.start(ZONE)
    const slot = await session.addExercise(workout.id, BENCH)
    const [set] = await db.workoutSets.where('workoutExerciseId').equals(slot.id).toArray()
    return set?.id ?? ''
  }

  it('applies quick taps to the stored value and stops at 0', async () => {
    const id = await firstSetId()
    await Promise.all([1, 2, 3].map(() => session.stepWeight(id, 2.5, 1, 'kg')))
    expect((await repos.workoutSets.get(id))?.weightKg).toBe(7.5)
    await session.stepReps(id, -20)
    expect((await repos.workoutSets.get(id))?.reps).toBe(0)
    for (let tap = 0; tap < 4; tap += 1) await session.stepWeight(id, 2.5, -1, 'kg')
    expect((await repos.workoutSets.get(id))?.weightKg).toBe(0)
  })

  it('steps in whole pounds when the weight is shown in pounds', async () => {
    const id = await firstSetId()
    await repos.workoutSets.update(id, { weightKg: toKg(45, 'lb') })
    for (let tap = 0; tap < 20; tap += 1) await session.stepWeight(id, 5, 1, 'lb')
    const weightKg = (await repos.workoutSets.get(id))?.weightKg ?? 0
    expect(fromKg(weightKg, 'lb')).toBe(145)
    expect(weightKg).toBe(65.77)
  })

  it('lands a weight converted from pounds on the kg grid', async () => {
    const id = await firstSetId()
    await repos.workoutSets.update(id, { weightKg: toKg(10, 'lb') })
    await session.stepWeight(id, 2.5, 1, 'kg')
    expect((await repos.workoutSets.get(id))?.weightKg).toBe(5)
    await repos.workoutSets.update(id, { weightKg: toKg(10, 'lb') })
    await session.stepWeight(id, 2.5, -1, 'kg')
    expect((await repos.workoutSets.get(id))?.weightKg).toBe(2.5)
  })
})

describe('setWeight', () => {
  it("moves a done set's later sets that are still at its old weight", async () => {
    const workout = await session.start(ZONE)
    const slot = await session.addExercise(workout.id, BENCH)
    const [first] = await db.workoutSets.where('workoutExerciseId').equals(slot.id).toArray()
    const second = await session.addSet(slot.id)
    const third = await session.addSet(slot.id)
    for (const { id } of [second, third]) await repos.workoutSets.update(id, { weightKg: 36.25 })
    await repos.workoutSets.update(third.id, { weightKg: 40 })
    await complete(first?.id ?? '', 36.25, 8)

    await session.setWeight(first?.id ?? '', 38.75)
    expect((await repos.workoutSets.get(first?.id ?? ''))?.weightKg).toBe(38.75)
    expect((await repos.workoutSets.get(second.id))?.weightKg).toBe(38.75)
    expect((await repos.workoutSets.get(third.id))?.weightKg).toBe(40)

    await session.stepWeight(first?.id ?? '', 2.5, 1, 'kg')
    expect((await repos.workoutSets.get(second.id))?.weightKg).toBe(40)
  })

  it('leaves later sets alone while the edited set is not done', async () => {
    const workout = await session.start(ZONE)
    const slot = await session.addExercise(workout.id, BENCH)
    const [first] = await db.workoutSets.where('workoutExerciseId').equals(slot.id).toArray()
    const second = await session.addSet(slot.id)
    await session.setWeight(first?.id ?? '', 50)
    expect((await repos.workoutSets.get(second.id))?.weightKg).toBe(second.weightKg)
  })
})

describe('startFromPlanDay', () => {
  async function pushDay() {
    const plan = await repos.plans.create({ name: 'Push Pull Legs', activatedAt: null })
    const day = await repos.planDays.create({ planId: plan.id, name: 'Push', position: 0 })
    const item = (exerciseId: string, position: number, targetSets: number, restS: number | null) =>
      repos.planItems.create({
        planId: plan.id,
        planDayId: day.id,
        exerciseId,
        position,
        supersetGroup: null,
        targetSets,
        repsMin: 8,
        repsMax: 12,
        restS,
        note: restS === null ? null : 'Seat at notch 4',
      })
    await item(SQUAT, 1, 2, null)
    await item(BENCH, 0, 3, 150)
    return day
  }

  it("lays out the day's exercises in order with their target sets, range and rest", async () => {
    const day = await pushDay()
    const workout = await session.startFromPlanDay(day.id, ZONE)
    expect(workout.planDayId).toBe(day.id)

    const state = await loadActive(session)
    expect(state?.slots.map(({ slot }) => [slot.exerciseId, slot.restS])).toEqual([
      [BENCH, 150],
      [SQUAT, null],
    ])
    expect(state?.slots[0]?.slot).toMatchObject({ repsMin: 8, repsMax: 12, note: null })
    // The plan's note is copied; the workout's own note starts empty.
    expect(state?.slots.map(({ slot }) => slot.planNote)).toEqual(['Seat at notch 4', null])
    expect(state?.slots.map(({ sets }) => sets.length)).toEqual([3, 2])
    // Never done before: the default weight, and the low end of the rep range.
    expect(state?.slots[0]?.sets.map((set) => [set.weightKg, set.reps])).toEqual([
      [0, 8],
      [0, 8],
      [0, 8],
    ])
  })

  it("prefills last time's weights and reps and shows the best weight of earlier workouts", async () => {
    const day = await pushDay()
    const first = await session.startFromPlanDay(day.id, ZONE)
    const firstState = await loadActive(session)
    const [heavy, light] = firstState?.slots[0]?.sets ?? []
    if (heavy === undefined || light === undefined) throw new Error('No sets')
    await complete(heavy.id, 70, 9)
    await complete(light.id, 65, 11)
    await session.finish(first.id)

    advance(86_400_000)
    await session.startFromPlanDay(day.id, ZONE)
    const state = await loadActive(session)
    // The third set had no match last time, so it repeats the last one.
    expect(state?.slots[0]?.sets.map((set) => [set.weightKg, set.reps])).toEqual([
      [70, 9],
      [65, 11],
      [65, 11],
    ])
    expect(state?.slots[0]?.bestKg).toBe(70)
    expect(state?.slots[1]?.bestKg).toBeNull()
  })

  it("carries a completed set's weight to the later sets that have none yet", async () => {
    const day = await pushDay()
    const first = await session.startFromPlanDay(day.id, ZONE)
    const [one, two, three] = (await loadActive(session))?.slots[0]?.sets ?? []
    if (one === undefined || two === undefined || three === undefined) throw new Error('No sets')
    await repos.workoutSets.update(one.id, { weightKg: 70 })
    await session.completeSet(one.id)
    const weights = async () =>
      (await loadActive(session))?.slots[0]?.sets.map((set) => set.weightKg)
    expect(await weights()).toEqual([70, 70, 70])

    // A lighter second set leaves the third as it is: it has a weight now.
    await repos.workoutSets.update(two.id, { weightKg: 65 })
    await session.completeSet(two.id)
    expect(await weights()).toEqual([70, 65, 70])
    // The other exercise of the day is untouched.
    expect((await loadActive(session))?.slots[1]?.sets.map((set) => set.weightKg)).toEqual([0, 0])
    await session.finish(first.id)
  })

  it('starts a new barbell exercise at the empty bar, and its later sets follow the first', async () => {
    const weights = async (exerciseId: string) =>
      (await slotOf(exerciseId)).sets.map((set) => set.weightKg)
    const done = async (id: string | undefined, kg: number) => {
      await session.setWeight(id ?? '', kg)
      return session.completeSet(id ?? '')
    }
    await startDay([{ exerciseId: BARBELL }, { exerciseId: DUMBBELL }])
    expect(await weights(BARBELL)).toEqual([20, 20, 20])
    expect(await weights(DUMBBELL)).toEqual([0, 0, 0])
    const [first] = (await slotOf(BARBELL)).sets
    await done(first?.id, 40)
    expect(await weights(BARBELL)).toEqual([40, 40, 40])

    // Next time a last set at the bar's weight is last time's, not a start.
    const [, second, third] = (await slotOf(BARBELL)).sets
    await done(second?.id, 40)
    const workout = await done(third?.id, 20)
    await session.finish(workout.id)
    advance(86_400_000)
    await startDay([{ exerciseId: BARBELL }])
    expect(await weights(BARBELL)).toEqual([40, 40, 20])
    await done((await slotOf(BARBELL)).sets[0]?.id, 45)
    expect(await weights(BARBELL)).toEqual([45, 40, 20])
  })

  it('resumes the workout in progress instead', async () => {
    const day = await pushDay()
    const active = await session.start(ZONE)
    expect(await session.startFromPlanDay(day.id, ZONE)).toEqual(active)
    expect(await db.workoutExercises.count()).toBe(0)
  })
})

describe('moveSlot', () => {
  it('moves an exercise and keeps a superset together', async () => {
    const workout = await session.start(ZONE)
    const bench = await session.addExercise(workout.id, BENCH)
    const squat = await session.addExercise(workout.id, SQUAT)
    const row = await session.addExercise(workout.id, '01960000-0000-7000-8000-000000000003')
    await session.linkWithNext(bench.id, true)
    const order = async () => (await loadActive(session))?.slots.map(({ slot }) => slot.id) ?? []

    await session.moveSlot(row.id, -1)
    expect(await order()).toEqual([row.id, bench.id, squat.id])
    await session.moveSlot(squat.id, -1)
    expect(await order()).toEqual([row.id, squat.id, bench.id])
  })
})

describe('rest', () => {
  // The built-in barbell bench press, whose default rest is 180 s.
  const BUILT_IN_BENCH = '00000000-0000-7000-8000-000000000001'

  async function workoutWithSets(exerciseId: string, count: number) {
    const workout = await session.start(ZONE)
    const slot = await session.addExercise(workout.id, exerciseId)
    for (let n = 1; n < count; n += 1) await session.addSet(slot.id)
    const sets = await db.workoutSets.where('workoutExerciseId').equals(slot.id).toArray()
    return { workout, slot, sets: sets.toSorted((a, b) => a.position - b.position) }
  }

  it("starts the exercise's default rest with the completed set, in one change", async () => {
    const { workout, sets } = await workoutWithSets(BUILT_IN_BENCH, 2)
    advance(60_000)
    const resting = await session.completeSet(sets[0]?.id ?? '')
    expect(resting).toMatchObject({
      restStartedAt: '2026-11-08T10:01:00.000Z',
      restEndsAt: '2026-11-08T10:04:00.000Z',
    })
    expect(await db.workouts.get(workout.id)).toEqual(resting)
    expect((await db.workoutSets.get(sets[0]?.id ?? ''))?.completedAt).toBe(clock.toISOString())
  })

  it("prefers the plan's rest copied to the slot, then a custom exercise's default", async () => {
    const custom = await repos.exercises.create({
      nameZh: '地雷管推举',
      nameEn: null,
      muscle: 'shoulders',
      secondaryMuscles: [],
      equipment: 'barbell',
      defaultRestS: 75,
      cues: null,
      logType: 'weight_reps',
    })
    const { slot, sets } = await workoutWithSets(custom.id, 3)
    expect((await session.completeSet(sets[0]?.id ?? '')).restEndsAt).toBe(
      '2026-11-08T10:01:15.000Z',
    )
    await repos.workoutExercises.update(slot.id, { restS: 30 })
    expect((await session.completeSet(sets[1]?.id ?? '')).restEndsAt).toBe(
      '2026-11-08T10:00:30.000Z',
    )
  })

  it('starts no rest after the last set still to do, or for a rest of 0', async () => {
    const { slot, sets } = await workoutWithSets(BUILT_IN_BENCH, 2)
    await session.completeSet(sets[0]?.id ?? '')
    const done = await session.completeSet(sets[1]?.id ?? '')
    expect(done).toMatchObject({ restStartedAt: null, restEndsAt: null })

    await session.uncompleteSet(sets[1]?.id ?? '')
    await repos.workoutExercises.update(slot.id, { restS: 0 })
    await session.addSet(slot.id)
    expect(await session.completeSet(sets[1]?.id ?? '')).toMatchObject({ restEndsAt: null })
  })

  it('rests only after each full round of a superset, for its one rest', async () => {
    const BUILT_IN_SQUAT = '00000000-0000-7000-8000-000000000002'
    const { workout, slot: a1 } = await workoutWithSets(BUILT_IN_BENCH, 3)
    const a2 = await session.addExercise(workout.id, BUILT_IN_SQUAT)
    await session.addSet(a2.id)
    await session.addSet(a2.id)
    await repos.workoutExercises.update(a2.id, { restS: 120 })
    await session.linkWithNext(a1.id, true)
    const state = await loadActive(session)
    expect(state?.slots.map(({ slot }) => slot.supersetGroup)).toEqual([0, 0])
    // The bench's default 180 s is longer than the squat's 120 s.
    expect(state?.slots.map(({ slot }) => slot.restS)).toEqual([180, 180])
    const [first, second] = state?.slots ?? []
    const rests: (string | null)[] = []
    for (let round = 0; round < 3; round += 1) {
      for (const member of [first, second]) {
        advance(60_000)
        const set = member?.sets[round]
        rests.push((await session.completeSet(set?.id ?? '')).restEndsAt)
      }
    }
    expect(rests).toEqual([
      null,
      '2026-11-08T10:05:00.000Z',
      null,
      '2026-11-08T10:07:00.000Z',
      null,
      null,
    ])

    await session.linkWithNext(a1.id, false)
    const split = await loadActive(session)
    expect(split?.slots.map(({ slot }) => slot.supersetGroup)).toEqual([null, null])
  })

  it('keeps a superset’s members at the same number of sets, and one rest', async () => {
    const BUILT_IN_SQUAT = '00000000-0000-7000-8000-000000000002'
    const { workout, slot: a1 } = await workoutWithSets(BUILT_IN_BENCH, 3)
    const a2 = await session.addExercise(workout.id, BUILT_IN_SQUAT)
    const counts = async () =>
      (await loadActive(session))?.slots.map(({ sets }) => sets.length) ?? []

    await session.linkWithNext(a1.id, true)
    expect(await counts()).toEqual([3, 3])
    const round = await session.addSet(a2.id)
    expect(round.workoutExerciseId).toBe(a1.id)
    expect(await counts()).toEqual([4, 4])

    await session.setSupersetRest(a2.id, 75)
    const rests = (await loadActive(session))?.slots.map(({ slot }) => slot.restS)
    expect(rests).toEqual([75, 75])
  })

  it('cancels the rest when the set is marked not done', async () => {
    const { sets } = await workoutWithSets(BUILT_IN_BENCH, 2)
    await session.completeSet(sets[0]?.id ?? '')
    const undone = await session.uncompleteSet(sets[0]?.id ?? '')
    expect(undone).toMatchObject({ restStartedAt: null, restEndsAt: null })
    expect((await db.workoutSets.get(sets[0]?.id ?? ''))?.completedAt).toBeNull()
  })

  it('moves the end in steps, never before now, and ends on request or finish', async () => {
    const { workout, sets } = await workoutWithSets(BUILT_IN_BENCH, 2)
    await session.completeSet(sets[0]?.id ?? '')
    expect((await session.adjustRest(workout.id, 15)).restEndsAt).toBe('2026-11-08T10:03:15.000Z')
    advance(60_000)
    expect((await session.adjustRest(workout.id, -600)).restEndsAt).toBe(clock.toISOString())
    expect(await session.endRest(workout.id)).toMatchObject({ restEndsAt: null })
    // Nothing to move once the rest has ended.
    expect((await session.adjustRest(workout.id, 15)).restEndsAt).toBeNull()

    await session.completeSet(sets[0]?.id ?? '')
    expect(await session.finish(workout.id)).toMatchObject({ restStartedAt: null })
  })
})

describe('progression', () => {
  const DUMBBELL_PRESS = '00000000-0000-7000-8000-000000000003'
  const DIP = '00000000-0000-7000-8000-000000000006'

  async function planDay(exerciseId: string) {
    const plan = await repos.plans.create({ name: 'Upper', activatedAt: null })
    const day = await repos.planDays.create({ planId: plan.id, name: 'Upper', position: 0 })
    await repos.planItems.create({
      planId: plan.id,
      planDayId: day.id,
      exerciseId,
      position: 0,
      supersetGroup: null,
      targetSets: 3,
      repsMin: 8,
      repsMax: 12,
      restS: null,
      note: null,
    })
    return day
  }

  // Starts the day, completes its sets at `weightKg` with `reps` each, and
  // finishes the workout a day before the next one.
  async function logDay(dayId: string, weightKg: number, reps: readonly number[]) {
    const workout = await session.startFromPlanDay(dayId, ZONE)
    const sets = (await loadActive(session))?.slots[0]?.sets ?? []
    for (const [index, set] of sets.entries()) await complete(set.id, weightKg, reps[index] ?? 0)
    await session.finish(workout.id)
    advance(86_400_000)
  }

  async function nextDay(dayId: string) {
    await session.startFromPlanDay(dayId, ZONE)
    const slot = (await loadActive(session))?.slots[0]
    if (slot === undefined) throw new Error('No slot')
    return slot
  }

  it('keeps the weight and counts down after reaching the top once', async () => {
    const day = await planDay(DUMBBELL_PRESS)
    await logDay(day.id, 20, [12, 12, 12])
    const slot = await nextDay(day.id)
    // Same weight, aiming at last time's 12 reps again.
    expect(slot.sets.map((set) => [set.weightKg, set.reps])).toEqual([
      [20, 12],
      [20, 12],
      [20, 12],
    ])
    expect(slot.progression).toEqual({
      kind: 'building',
      sets: 3,
      reps: 12,
      done: 1,
      workouts: 2,
      then: 'heavier',
    })
  })

  it('starts one weight step heavier after reaching the top twice in a row', async () => {
    await repos.weightSteps.create({ equipment: 'dumbbell', weightUnit: 'kg', step: 2.5 })
    const day = await planDay(DUMBBELL_PRESS)
    await logDay(day.id, 20, [12, 12, 12])
    await logDay(day.id, 20, [12, 12, 12])
    const slot = await nextDay(day.id)
    expect(slot.sets.map((set) => [set.weightKg, set.reps])).toEqual([
      [22.5, 8],
      [22.5, 8],
      [22.5, 8],
    ])
    expect(slot.progression).toEqual({
      kind: 'heavier',
      sets: 3,
      reps: 12,
      workouts: 2,
      step: 2.5,
      unit: 'kg',
    })
    // The last-time column still shows what was done.
    expect(slot.previous.map((set) => set.weightKg)).toEqual([20, 20, 20])
  })

  it('adds weight after one workout at the top when the user chose one', async () => {
    const day = await planDay(DUMBBELL_PRESS)
    await progressionSettings.set({ topWorkouts: 1 })
    await logDay(day.id, 20, [12, 12, 12])
    const slot = await nextDay(day.id)
    expect(slot.progression).toMatchObject({ kind: 'heavier', workouts: 1 })
    expect(slot.sets.map((set) => set.weightKg)).toEqual([22, 22, 22])
  })

  it('starts as last time with the suggestion turned off', async () => {
    const day = await planDay(DUMBBELL_PRESS)
    await progressionSettings.set({ enabled: false })
    await logDay(day.id, 20, [12, 12, 12])
    await logDay(day.id, 20, [12, 12, 12])
    const slot = await nextDay(day.id)
    expect(slot.progression).toBeNull()
    expect(slot.sets.map((set) => [set.weightKg, set.reps])).toEqual([
      [20, 12],
      [20, 12],
      [20, 12],
    ])
  })

  it('starts lighter after a break and climbs back, then progresses as before', async () => {
    await repos.weightSteps.create({ equipment: 'dumbbell', weightUnit: 'kg', step: 2.5 })
    const day = await planDay(DUMBBELL_PRESS)
    await logDay(day.id, 50, [12, 12, 12])
    await logDay(day.id, 50, [12, 12, 12])
    // logDay already moved on by a day: 43 days since the last workout.
    advance(42 * 86_400_000)
    const starts: unknown[] = []
    for (let workout = 1; workout <= 4; workout += 1) {
      const slot = await nextDay(day.id)
      const kind = slot.progression?.kind
      starts.push([kind, ...slot.sets.map((set) => set.weightKg)])
      for (const set of slot.sets) await complete(set.id, set.weightKg, 12)
      await session.finish(slot.slot.workoutId)
      advance(3 * 86_400_000)
    }
    expect(starts).toEqual([
      ['easeBack', 40, 40, 40],
      ['easeBack', 45, 45, 45],
      ['easeBack', 50, 50, 50],
      // The workouts before the break do not confirm the weight again.
      ['building', 50, 50, 50],
    ])
  })

  it('starts lighter after a break with adding weight turned off', async () => {
    const day = await planDay(DUMBBELL_PRESS)
    await progressionSettings.set({ enabled: false })
    await logDay(day.id, 50, [10, 10, 10])
    advance(21 * 86_400_000)
    const slot = await nextDay(day.id)
    expect(slot.progression).toMatchObject({ kind: 'easeBack', days: 22, target: 50 })
    expect(slot.sets.every((set) => set.weightKg < 50 && set.reps === 10)).toBe(true)
  })

  it('does half the sets at the same weight in a lighter week, then carries on from before', async () => {
    const day = await planDay(DUMBBELL_PRESS)
    await logDay(day.id, 20, [12, 12, 12])
    await logDay(day.id, 20, [12, 12, 12])
    // The clock stands at 11-10; the week runs from there.
    const [startsOn, endsOn] = ['2026-11-10', '2026-11-16'].map((d) => localDateSchema.parse(d))
    if (startsOn === undefined || endsOn === undefined) throw new Error('No days')
    await repos.lighterWeeks.create({ startsOn, endsOn })

    const lighter = await nextDay(day.id)
    expect((await loadActive(session))?.lighter).toBe(true)
    expect(lighter.progression).toBeNull()
    expect(lighter.sets.map((set) => [set.weightKg, set.reps])).toEqual([
      [20, 12],
      [20, 12],
    ])
    for (const set of lighter.sets) await complete(set.id, 20, 8)
    await session.finish(lighter.slot.workoutId)
    advance(7 * 86_400_000)

    // The two workouts before the week still confirm the weight, and the
    // last-time column shows the last full workout.
    const slot = await nextDay(day.id)
    expect((await loadActive(session))?.lighter).toBe(false)
    expect(slot.progression).toMatchObject({ kind: 'heavier', sets: 3 })
    expect(slot.sets.map((set) => set.weightKg)).toEqual([22, 22, 22])
    expect(slot.previous).toHaveLength(3)
  })

  it('waits with the climb after a break during a lighter week, then goes on', async () => {
    await repos.weightSteps.create({ equipment: 'dumbbell', weightUnit: 'kg', step: 2.5 })
    const day = await planDay(DUMBBELL_PRESS)
    await logDay(day.id, 50, [12, 12, 12])
    advance(42 * 86_400_000)
    // Back on 12-21; the week runs from the day after.
    await logDay(day.id, 40, [12, 12, 12])
    const [startsOn, endsOn] = ['2026-12-22', '2026-12-28'].map((d) => localDateSchema.parse(d))
    if (startsOn === undefined || endsOn === undefined) throw new Error('No days')
    await repos.lighterWeeks.create({ startsOn, endsOn })
    const lighter = await nextDay(day.id)
    expect(lighter.slot.workoutId).toBeTruthy()
    expect((await loadActive(session))?.lighter).toBe(true)
    expect(lighter.progression).toBeNull()
    expect(lighter.sets.map((set) => set.weightKg)).toEqual([40, 40])
    for (const set of lighter.sets) await complete(set.id, 40, 12)
    await session.finish(lighter.slot.workoutId)
    advance(7 * 86_400_000)
    const slot = await nextDay(day.id)
    expect(slot.progression).toMatchObject({ kind: 'easeBack', target: 50 })
    expect(slot.sets.map((set) => set.weightKg)).toEqual([45, 45, 45])
  })

  it('carries on from a weight added during a lighter week', async () => {
    const day = await planDay(DUMBBELL_PRESS)
    await logDay(day.id, 20, [10, 10, 10])
    const only = localDateSchema.parse('2026-11-09')
    await repos.lighterWeeks.create({ startsOn: only, endsOn: only })
    await logDay(day.id, 24, [9, 9])
    const slot = await nextDay(day.id)
    expect(slot.sets.map((set) => [set.weightKg, set.reps])).toEqual([
      [24, 9],
      [24, 9],
      [24, 9],
    ])
  })

  it('prefills from a lighter workout when there is no other', async () => {
    const day = await planDay(DUMBBELL_PRESS)
    const only = localDateSchema.parse('2026-11-08')
    await repos.lighterWeeks.create({ startsOn: only, endsOn: only })
    await logDay(day.id, 20, [10, 9])
    const slot = await nextDay(day.id)
    expect(slot.sets.map((set) => [set.weightKg, set.reps])).toEqual([
      [20, 10],
      [20, 9],
      [20, 9],
    ])
  })

  it('keeps the weight when only some sets reached the top', async () => {
    const day = await planDay(DUMBBELL_PRESS)
    await logDay(day.id, 20, [12, 11, 10])
    const slot = await nextDay(day.id)
    // Each set aims at what it did last time, not the bottom of the range.
    expect(slot.sets.map((set) => [set.weightKg, set.reps])).toEqual([
      [20, 12],
      [20, 11],
      [20, 10],
    ])
    expect(slot.progression).toBeNull()
  })

  it('keeps the weight and says why after missing the bottom twice in a row', async () => {
    const day = await planDay(DUMBBELL_PRESS)
    await logDay(day.id, 20, [9, 8, 7])
    await logDay(day.id, 20, [8, 7, 6])
    const slot = await nextDay(day.id)
    expect(slot.sets.map((set) => [set.weightKg, set.reps])).toEqual([
      [20, 8],
      [20, 7],
      [20, 6],
    ])
    expect(slot.progression).toEqual({ kind: 'hold', reps: 8, workouts: 2 })
  })

  it('adds reps, not load, to a bodyweight exercise', async () => {
    const day = await planDay(DIP)
    await logDay(day.id, 0, [12, 12, 12])
    await logDay(day.id, 0, [12, 13, 12])
    const slot = await nextDay(day.id)
    expect(slot.sets.map((set) => [set.weightKg, set.reps])).toEqual([
      [0, 13],
      [0, 14],
      [0, 13],
    ])
    expect(slot.progression).toMatchObject({ kind: 'moreReps', addReps: 1 })
  })

  it("steps in the exercise's unit outside a plan, from the default range", async () => {
    await repos.exerciseUnits.create({ exerciseId: DUMBBELL_PRESS, weightUnit: 'lb' })
    const first = await session.start(ZONE)
    const slot = await session.addExercise(first.id, DUMBBELL_PRESS)
    const [set] = (await loadActive(session))?.slots[0]?.sets ?? []
    if (set === undefined) throw new Error('No set')
    await complete(set.id, toKg(45, 'lb'), 12)
    await session.finish(first.id)
    advance(86_400_000)
    const again = await session.start(ZONE)
    await session.addExercise(again.id, DUMBBELL_PRESS)
    const [repeat] = (await loadActive(session))?.slots[0]?.sets ?? []
    if (repeat === undefined) throw new Error('No set')
    await complete(repeat.id, toKg(45, 'lb'), 12)
    await session.finish(again.id)
    advance(86_400_000)

    const second = await session.start(ZONE)
    await session.addExercise(second.id, slot.exerciseId)
    const [next] = (await loadActive(session))?.slots[0]?.sets ?? []
    expect(next && fromKg(next.weightKg, 'lb')).toBe(50)
    expect(next?.reps).toBe(8)
  })
})

describe('timed and cardio sets', () => {
  async function customExercise(logType: 'duration' | 'cardio') {
    return repos.exercises.create({
      nameZh: logType === 'cardio' ? '爬楼机' : '平板支撑',
      nameEn: null,
      muscle: logType === 'cardio' ? 'quads' : 'core',
      secondaryMuscles: [],
      equipment: logType === 'cardio' ? 'machine' : 'bodyweight',
      defaultRestS: 60,
      cues: null,
      logType,
    })
  }

  it('starts a new exercise from the first hold and cardio times', async () => {
    const workout = await session.start(ZONE)
    const plank = await session.addExercise(workout.id, (await customExercise('duration')).id)
    const climber = await session.addExercise(workout.id, (await customExercise('cardio')).id)
    const [hold] = await db.workoutSets.where('workoutExerciseId').equals(plank.id).toArray()
    const [cardio] = await db.workoutSets.where('workoutExerciseId').equals(climber.id).toArray()
    expect(hold).toMatchObject({ weightKg: 0, reps: 0, durationS: 30, distanceM: null })
    expect(cardio).toMatchObject({ weightKg: 0, reps: 0, durationS: 1200, level: null })
  })

  it('prefills from last time and adjusts from the stored value', async () => {
    const climber = await customExercise('cardio')
    const first = await session.start(ZONE)
    const slot = await session.addExercise(first.id, climber.id)
    const [set] = await db.workoutSets.where('workoutExerciseId').equals(slot.id).toArray()
    await repos.workoutSets.update(set?.id ?? '', { distanceM: 2100, level: 8, energyKcal: 210 })
    await session.completeSet(set?.id ?? '')
    advance(60_000)
    await session.finish(first.id)
    advance(86_400_000)

    const second = await session.start(ZONE)
    const next = await session.addExercise(second.id, climber.id)
    const [today] = await db.workoutSets.where('workoutExerciseId').equals(next.id).toArray()
    expect(today).toMatchObject({
      durationS: 1200,
      distanceM: 2100,
      level: 8,
      energyKcal: null,
      avgHeartRateBpm: null,
      inclinePct: null,
      floors: null,
    })
    await session.adjustSet(today?.id ?? '', ({ level }) => ({ level: (level ?? 0) + 1 }))
    await session.adjustSet(today?.id ?? '', ({ level }) => ({ level: (level ?? 0) + 1 }))
    expect((await db.workoutSets.get(today?.id ?? ''))?.level).toBe(10)
  })

  it('starts no rest after a cardio set, but does after a hold', async () => {
    const workout = await session.start(ZONE)
    const climber = await session.addExercise(workout.id, (await customExercise('cardio')).id)
    const plank = await session.addExercise(workout.id, (await customExercise('duration')).id)
    await session.addSet(climber.id)
    await session.addSet(plank.id)
    const setOf = async (slotId: string) =>
      (await db.workoutSets.where('workoutExerciseId').equals(slotId).sortBy('position'))[0]
    expect((await session.completeSet((await setOf(climber.id))?.id ?? '')).restEndsAt).toBeNull()
    expect((await session.completeSet((await setOf(plank.id))?.id ?? '')).restEndsAt).not.toBeNull()
  })
})

const builtIn = (n: number) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`
const BARBELL = builtIn(1)
const DUMBBELL = builtIn(3)
const ROW = builtIn(17)
const CURL = builtIn(33)
const TREADMILL = builtIn(165)

// A plan day's workout: each exercise with three sets of 8 to 12 reps.
async function startDay(items: { exerciseId: string; supersetGroup?: number }[]) {
  const plan = await repos.plans.create({ name: 'Plan', activatedAt: null })
  const day = await repos.planDays.create({ planId: plan.id, name: 'Day', position: 0 })
  for (const [position, { exerciseId, supersetGroup = null }] of items.entries()) {
    await repos.planItems.create({
      planId: plan.id,
      planDayId: day.id,
      exerciseId,
      position,
      supersetGroup,
      targetSets: 3,
      repsMin: 8,
      repsMax: 12,
      restS: 75,
      note: 'Seat at 4',
    })
  }
  await session.startFromPlanDay(day.id, ZONE)
}

// Each slot as "exercise: done or planned sets", with its superset group.
async function slots() {
  const state = await loadActive(session)
  return (state?.slots ?? []).map(({ slot, sets }) => ({
    slot,
    sets,
    shape: [
      slot.exerciseId,
      sets.map(({ completedAt }) => (completedAt === null ? 'o' : 'x')).join(''),
      slot.supersetGroup,
    ],
  }))
}
const shapes = async () => (await slots()).map(({ shape }) => shape)
async function slotOf(exerciseId: string) {
  const found = (await slots()).find(({ slot }) => slot.exerciseId === exerciseId)
  if (found === undefined) throw new Error(`No slot for ${exerciseId}`)
  return found
}
async function completeNext(exerciseId: string) {
  const next = (await slots())
    .filter(({ slot }) => slot.exerciseId === exerciseId)
    .flatMap(({ sets }) => sets)
    .find(({ completedAt }) => completedAt === null)
  await complete(next?.id ?? '', 60, 10)
}

describe('swapExercise', () => {
  it('replaces an exercise not started, with its sets, rep range, rest and note', async () => {
    await startDay([{ exerciseId: BARBELL }, { exerciseId: ROW }])
    const { slot } = await slotOf(BARBELL)
    await repos.workoutExercises.update(slot.id, { note: 'Crowded today' })
    await session.swapExercise(slot.id, DUMBBELL)

    expect(await shapes()).toEqual([
      [DUMBBELL, 'ooo', null],
      [ROW, 'ooo', null],
    ])
    expect((await slotOf(DUMBBELL)).slot).toMatchObject({
      repsMin: 8,
      repsMax: 12,
      restS: 75,
      note: 'Crowded today',
      planNote: null,
    })
    expect((await db.planItems.toArray()).map(({ exerciseId }) => exerciseId)).toContain(BARBELL)
  })

  it("prefills the new exercise's own last weight", async () => {
    const earlier = await session.start(ZONE)
    await session.addExercise(earlier.id, DUMBBELL)
    const [set] = await db.workoutSets.toArray()
    await complete(set?.id ?? '', 22.5, 9)
    await session.finish(earlier.id)
    advance(86_400_000)

    await startDay([{ exerciseId: BARBELL }])
    const { slot } = await slotOf(BARBELL)
    const [best] = await session.swapOptions(slot.id)
    expect(best).toMatchObject({ exercise: { id: DUMBBELL }, last: { weightKg: 22.5, reps: 9 } })
    await session.swapExercise(slot.id, DUMBBELL)
    expect((await slotOf(DUMBBELL)).sets.map(({ weightKg, reps }) => [weightKg, reps])).toEqual([
      [22.5, 9],
      [22.5, 9],
      [22.5, 9],
    ])
  })

  it('keeps completed sets with the old exercise and swaps the rest', async () => {
    await startDay([{ exerciseId: BARBELL }, { exerciseId: ROW }])
    await completeNext(BARBELL)
    await session.swapExercise((await slotOf(BARBELL)).slot.id, DUMBBELL)
    expect(await shapes()).toEqual([
      [BARBELL, 'x', null],
      [DUMBBELL, 'oo', null],
      [ROW, 'ooo', null],
    ])
  })

  it('keeps the place in a superset not started', async () => {
    await startDay([
      { exerciseId: BARBELL, supersetGroup: 0 },
      { exerciseId: ROW, supersetGroup: 0 },
    ])
    await session.swapExercise((await slotOf(BARBELL)).slot.id, DUMBBELL)
    expect(await shapes()).toEqual([
      [DUMBBELL, 'ooo', 0],
      [ROW, 'ooo', 0],
    ])
  })

  it('splits a superset swapped after its first round, so the rounds stay aligned', async () => {
    await startDay([
      { exerciseId: BARBELL, supersetGroup: 0 },
      { exerciseId: ROW, supersetGroup: 0 },
      { exerciseId: CURL },
    ])
    await completeNext(BARBELL)
    await completeNext(ROW)
    // The first exercise of round 2 is done when the second one's machine is taken.
    await completeNext(BARBELL)
    await session.swapExercise((await slotOf(ROW)).slot.id, DUMBBELL)
    expect(await shapes()).toEqual([
      [BARBELL, 'x', 0],
      [ROW, 'x', 0],
      [BARBELL, 'xo', 1],
      [DUMBBELL, 'oo', 1],
      [CURL, 'ooo', null],
    ])
    // Round 2 ends with the new exercise, and its rest is the superset's.
    const [next] = (await slotOf(DUMBBELL)).sets
    const workout = await session.completeSet(next?.id ?? '')
    expect(Date.parse(workout.restEndsAt ?? '') - clock.getTime()).toBe(75_000)
  })

  it("keeps the partner's later rounds beside last time's same rounds", async () => {
    const earlier = await session.start(ZONE)
    const row = await session.addExercise(earlier.id, ROW)
    for (const weightKg of [60, 55, 50, 45]) {
      if (weightKg !== 60) await session.addSet(row.id)
      const open = (await slotOf(ROW)).sets.find(({ completedAt }) => completedAt === null)
      await complete(open?.id ?? '', weightKg, 10)
    }
    await session.finish(earlier.id)
    advance(86_400_000)

    await startDay([
      { exerciseId: BARBELL, supersetGroup: 0 },
      { exerciseId: ROW, supersetGroup: 0 },
    ])
    await completeNext(BARBELL)
    await completeNext(ROW)
    const swap = await session.swapExercise((await slotOf(BARBELL)).slot.id, DUMBBELL)
    const laterRow = swap.splitSlots[0]?.toId ?? ''
    await session.addSet(laterRow)
    const state = await loadActive(session)
    const later = state?.slots.find(({ slot }) => slot.id === laterRow)
    expect(later?.sets.map(({ weightKg }) => weightKg)).toEqual([55, 50, 45])
    expect(later?.previous.map(({ weightKg }) => weightKg)).toEqual([55, 50, 45])
  })

  it('leaves the open round of the partner in the old superset', async () => {
    await startDay([
      { exerciseId: BARBELL, supersetGroup: 0 },
      { exerciseId: ROW, supersetGroup: 0 },
    ])
    await completeNext(BARBELL)
    await session.swapExercise((await slotOf(BARBELL)).slot.id, DUMBBELL)
    expect(await shapes()).toEqual([
      [BARBELL, 'x', 0],
      [ROW, 'o', 0],
      [DUMBBELL, 'oo', 1],
      [ROW, 'oo', 1],
    ])
  })

  it('swaps to cardio as one set without a rep range', async () => {
    await startDay([{ exerciseId: BARBELL }])
    await session.swapExercise((await slotOf(BARBELL)).slot.id, TREADMILL)
    const { slot, sets } = await slotOf(TREADMILL)
    expect(sets).toHaveLength(1)
    expect(slot).toMatchObject({ repsMin: null, repsMax: null })
  })

  it.each([0, 1])('undoes a swap in a superset after %i rounds', async (rounds) => {
    await startDay([
      { exerciseId: BARBELL, supersetGroup: 0 },
      { exerciseId: ROW, supersetGroup: 0 },
      { exerciseId: CURL },
    ])
    for (let round = 0; round < rounds; round += 1) {
      await completeNext(BARBELL)
      await completeNext(ROW)
    }
    const before = await shapes()
    const swap = await session.swapExercise((await slotOf(BARBELL)).slot.id, DUMBBELL)
    await session.undoSwap(swap)
    expect(await shapes()).toEqual(before)
    expect((await slotOf(BARBELL)).slot.planNote).toBe('Seat at 4')
  })

  it('does not undo a swap once a set of the new exercise is done', async () => {
    await startDay([{ exerciseId: BARBELL }])
    const swap = await session.swapExercise((await slotOf(BARBELL)).slot.id, DUMBBELL)
    await completeNext(DUMBBELL)
    await session.undoSwap(swap)
    expect(await shapes()).toEqual([[DUMBBELL, 'xoo', null]])
  })
})

describe('warm-up sets', () => {
  // A plan day of `items` started after a workout with `lastKg` for each exercise.
  async function startAfter(lastKg: Record<string, number>, items: Parameters<typeof startDay>[0]) {
    const earlier = await session.start(ZONE)
    for (const [exerciseId, weightKg] of Object.entries(lastKg)) {
      const { id } = await session.addExercise(earlier.id, exerciseId)
      for (let n = 0; n < 3; n += 1) {
        if (n > 0) await session.addSet(id)
        const open = (await slotOf(exerciseId)).sets.find(({ completedAt }) => completedAt === null)
        await complete(open?.id ?? '', weightKg, 9)
      }
    }
    await session.finish(earlier.id)
    advance(86_400_000)
    await startDay(items)
  }
  const kinds = async (exerciseId: string) =>
    (await slotOf(exerciseId)).sets.map(({ kind, weightKg, reps }) => [kind, weightKg, reps])
  const offers = async () =>
    (await loadActive(session))?.slots.map(({ warmUps }) =>
      warmUps.map(({ weightKg, reps }) => [weightKg, reps]),
    )
  const addTo = async (exerciseId: string) => session.addWarmUps((await slotOf(exerciseId)).slot.id)
  const working = ['working', 100, 9]
  const ramp = [
    ['warmup', 40, 8],
    ['warmup', 60, 5],
    ['warmup', 80, 3],
  ]

  it('puts the offered sets first, once, and takes them out again', async () => {
    await startAfter({ [BARBELL]: 100, [DUMBBELL]: 30 }, [
      { exerciseId: BARBELL },
      { exerciseId: DUMBBELL },
    ])
    expect(await offers()).toEqual([ramp.map(([, ...values]) => values), [[22, 5]]])
    await Promise.all([addTo(BARBELL), addTo(BARBELL)])
    expect(await kinds(BARBELL)).toEqual([...ramp, working, working, working])
    expect((await offers())?.[0]).toEqual([])

    await session.removeWarmUps((await slotOf(BARBELL)).slot.id)
    expect(await kinds(BARBELL)).toEqual([working, working, working])
    await addTo(BARBELL)
    expect(await kinds(BARBELL)).toEqual([...ramp, working, working, working])
  })

  it('does not carry a warm-up weight to working sets still at the empty bar', async () => {
    await startDay([{ exerciseId: BARBELL }])
    const { slot, sets } = await slotOf(BARBELL)
    await session.setWeight(sets[0]?.id ?? '', 100)
    await session.addWarmUps(slot.id)
    const [warmUp, , , first] = (await slotOf(BARBELL)).sets
    await session.completeSet(warmUp?.id ?? '')
    expect((await kinds(BARBELL)).map(([, kg]) => kg)).toEqual([40, 60, 80, 100, 20, 20])
    await session.completeSet(first?.id ?? '')
    expect((await kinds(BARBELL)).map(([, kg]) => kg)).toEqual([40, 60, 80, 100, 100, 100])
  })

  it("follows the exercise's unit and the user's own step", async () => {
    await startAfter({ [BARBELL]: toKg(225, 'lb') }, [{ exerciseId: BARBELL }])
    await createWeightUnitStore(db, repos).set(BARBELL, 'lb')
    const pounds = async () => (await offers())?.[0]?.map(([kg]) => fromKg(kg ?? 0, 'lb'))
    expect(await pounds()).toEqual([90, 135, 180])
    await createWeightStepStore(db, repos).set('barbell', 'lb', 10)
    expect(await pounds()).toEqual([90, 130, 180])
  })

  it('rests briefly after a warm-up and keeps completed ones when the rest are removed', async () => {
    await startAfter({ [BARBELL]: 100 }, [{ exerciseId: BARBELL }])
    await addTo(BARBELL)
    const [first] = (await slotOf(BARBELL)).sets
    const workout = await session.completeSet(first?.id ?? '')
    expect(Date.parse(workout.restEndsAt ?? '') - clock.getTime()).toBe(60_000)
    await session.removeWarmUps((await slotOf(BARBELL)).slot.id)
    expect((await kinds(BARBELL)).map(([kind]) => kind)).toEqual([
      'warmup',
      'working',
      'working',
      'working',
    ])
    expect((await offers())?.[0]).toEqual([])
  })

  it('does not let last time’s warm-ups take the place of working sets', async () => {
    await startAfter({ [BARBELL]: 100 }, [{ exerciseId: BARBELL }])
    await addTo(BARBELL)
    for (const { id, weightKg, reps } of (await slotOf(BARBELL)).sets) {
      await complete(id, weightKg, reps)
    }
    const workout = await session.findActive()
    await session.finish(workout?.id ?? '')
    advance(86_400_000)
    await session.startFromPlanDay(workout?.planDayId ?? '', ZONE)
    expect(await kinds(BARBELL)).toEqual([working, working, working])
    expect((await offers())?.[0]).toHaveLength(3)
  })

  it('reads last time from the last workout with more than warm-ups', async () => {
    await startAfter({ [BARBELL]: 100 }, [{ exerciseId: BARBELL }])
    await addTo(BARBELL)
    for (let n = 0; n < 3; n += 1) await completeNext(BARBELL)
    const workout = await session.findActive()
    await session.finish(workout?.id ?? '')
    advance(86_400_000)
    await session.startFromPlanDay(workout?.planDayId ?? '', ZONE)
    expect(await kinds(BARBELL)).toEqual([working, working, working])
  })

  it('leaves the working sets alone when a done warm-up is corrected', async () => {
    await startDay([{ exerciseId: BARBELL }])
    const { slot, sets } = await slotOf(BARBELL)
    await session.setWeight(sets[0]?.id ?? '', 100)
    await session.addWarmUps(slot.id)
    const [warmUp, second] = (await slotOf(BARBELL)).sets
    await session.setWeight(warmUp?.id ?? '', 0)
    await session.setWeight(second?.id ?? '', 0)
    await session.completeSet(warmUp?.id ?? '')
    await session.setWeight(warmUp?.id ?? '', 20)
    expect((await kinds(BARBELL)).map(([, kg]) => kg)).toEqual([20, 20, 80, 100, 20, 20])
  })

  it('counts a done set marked as a warm-up later on as a round of a swap', async () => {
    await startDay([
      { exerciseId: BARBELL, supersetGroup: 0 },
      { exerciseId: ROW, supersetGroup: 0 },
    ])
    for (const exerciseId of [BARBELL, ROW, BARBELL, ROW]) await completeNext(exerciseId)
    const { slot, sets } = await slotOf(BARBELL)
    await repos.workoutSets.update(sets[1]?.id ?? '', { kind: 'warmup' })
    await session.swapExercise(slot.id, DUMBBELL)
    expect(await shapes()).toEqual([
      [BARBELL, 'xx', 0],
      [ROW, 'xx', 0],
      [DUMBBELL, 'o', 1],
      [ROW, 'o', 1],
    ])
  })

  it('adds no rounds to a superset joined or swapped after warm-ups', async () => {
    await startAfter({ [BARBELL]: 100, [ROW]: 50 }, [{ exerciseId: BARBELL }, { exerciseId: ROW }])
    await addTo(BARBELL)
    await session.linkWithNext((await slotOf(BARBELL)).slot.id, true)
    expect(await shapes()).toEqual([
      [BARBELL, 'oooooo', 0],
      [ROW, 'ooo', 0],
    ])
    // The warm-ups and the first round, then the row's machine is taken.
    for (let n = 0; n < 4; n += 1) await completeNext(BARBELL)
    await completeNext(ROW)
    const before = await shapes()
    const swap = await session.swapExercise((await slotOf(ROW)).slot.id, CURL)
    expect(await shapes()).toEqual([
      [BARBELL, 'xxxx', 0],
      [ROW, 'x', 0],
      [BARBELL, 'oo', 1],
      [CURL, 'oo', 1],
    ])
    const later = (await loadActive(session))?.slots[2]
    expect(later?.previous).toHaveLength(2)
    await session.undoSwap(swap)
    expect(await shapes()).toEqual(before)
    expect((await kinds(BARBELL)).map(([kind]) => kind)).toEqual([
      'warmup',
      'warmup',
      'warmup',
      'working',
      'working',
      'working',
    ])
  })

  it('keeps a superset whole when an exercise is swapped after its warm-ups', async () => {
    await startAfter({ [BARBELL]: 100 }, [
      { exerciseId: ROW, supersetGroup: 0 },
      { exerciseId: BARBELL, supersetGroup: 0 },
      { exerciseId: CURL },
    ])
    await addTo(BARBELL)
    for (let n = 0; n < 3; n += 1) await completeNext(BARBELL)
    const before = await shapes()
    const swap = await session.swapExercise((await slotOf(BARBELL)).slot.id, DUMBBELL)
    expect(await shapes()).toEqual([
      [BARBELL, 'xxx', null],
      [ROW, 'ooo', 0],
      [DUMBBELL, 'ooo', 0],
      [CURL, 'ooo', null],
    ])
    await session.undoSwap(swap)
    expect(await shapes()).toEqual(before)
  })
})

describe('heavy and light sets of one exercise', () => {
  async function heavyLightDay() {
    const plan = await repos.plans.create({ name: 'Upper', activatedAt: null })
    const day = await repos.planDays.create({ planId: plan.id, name: 'Upper', position: 0 })
    const items = [
      { exerciseId: BARBELL, supersetGroup: 0, repsMin: 4, repsMax: 6 },
      { exerciseId: ROW, supersetGroup: 0, repsMin: 8, repsMax: 12 },
      { exerciseId: BARBELL, supersetGroup: null, repsMin: 10, repsMax: 12 },
    ]
    for (const [position, item] of items.entries()) {
      await repos.planItems.create({
        ...item,
        planId: plan.id,
        planDayId: day.id,
        position,
        targetSets: 2,
        restS: null,
        note: null,
      })
    }
    return day.id
  }

  const benches = async () =>
    (await slots()).filter(({ slot }) => slot.exerciseId === BARBELL).map(({ sets }) => sets)
  const weights = async () => (await benches()).map((sets) => sets.map(({ weightKg }) => weightKg))

  // Does the day with these bench sets, [kg, reps] each, leaving out a slot given
  // as null, and finishes the workout `days` days before the next one.
  async function logDay(
    dayId: string,
    heavy: readonly [number, number] | null,
    light: readonly [number, number] | null,
    days = 3,
  ) {
    const workout = await session.startFromPlanDay(dayId, ZONE)
    const [heavySets = [], lightSets = []] = await benches()
    if (heavy !== null) for (const { id } of heavySets) await complete(id, ...heavy)
    if (light !== null) for (const { id } of lightSets) await complete(id, ...light)
    await session.finish(workout.id)
    advance(days * 86_400_000)
  }

  it('starts each slot from its own last weight, with its own suggestion', async () => {
    const day = await heavyLightDay()
    await logDay(day, [80, 6], [50, 11])
    await logDay(day, [80, 6], [50, 11])
    await session.startFromPlanDay(day, ZONE)
    // Only the heavy sets reached the top of their range twice.
    expect(await weights()).toEqual([
      [82.5, 82.5],
      [50, 50],
    ])
    const state = await loadActive(session)
    const [heavy, , light] = state?.slots ?? []
    expect(heavy?.progression).toMatchObject({ kind: 'heavier', sets: 2, reps: 6 })
    expect(light?.progression).toBeNull()
    expect(light?.previous.map(({ weightKg }) => weightKg)).toEqual([50, 50])
    const added = await session.addSet(light?.slot.id ?? '')
    expect(added.weightKg).toBe(50)
  })

  it.each([
    ['light', [80, 5], null],
    ['heavy', null, [50, 11]],
  ] as const)('looks further back for the %s slot when it was skipped', async (_, heavy, light) => {
    const day = await heavyLightDay()
    await logDay(day, [80, 5], [50, 11])
    await logDay(day, heavy, light)
    await session.startFromPlanDay(day, ZONE)
    expect(await weights()).toEqual([
      [80, 80],
      [50, 50],
    ])
  })

  it('does not take the light slot for the heavy one when that was removed', async () => {
    const day = await heavyLightDay()
    await logDay(day, [80, 5], [50, 11])
    const workout = await session.startFromPlanDay(day, ZONE)
    const [heavySets = [], lightSets = []] = await benches()
    for (const { id } of heavySets) await repos.workoutSets.remove(id)
    await repos.workoutExercises.remove(heavySets[0]?.workoutExerciseId ?? '')
    for (const { id } of lightSets) await complete(id, 50, 12)
    await session.finish(workout.id)
    advance(86_400_000)
    await session.startFromPlanDay(day, ZONE)
    expect(await weights()).toEqual([
      [80, 80],
      [50, 50],
    ])
  })

  it('takes no break from a slot left out while the other one was trained', async () => {
    const day = await heavyLightDay()
    await logDay(day, [80, 5], [50, 11], 7)
    for (let week = 0; week < 3; week += 1) await logDay(day, [90, 5], null, 7)
    await session.startFromPlanDay(day, ZONE)
    expect(await weights()).toEqual([
      [90, 90],
      [50, 50],
    ])
    expect((await loadActive(session))?.slots.map(({ progression }) => progression)).toEqual([
      null,
      null,
      null,
    ])
  })

  it('starts both slots lighter after a break from the exercise', async () => {
    const day = await heavyLightDay()
    await logDay(day, [80, 5], [50, 11], 24)
    await session.startFromPlanDay(day, ZONE)
    expect(await weights()).toEqual([
      [72.5, 72.5],
      [45, 45],
    ])
  })

  it('keeps the light slot second when the heavy one is removed today', async () => {
    const day = await heavyLightDay()
    await logDay(day, [80, 5], [50, 11])
    await session.startFromPlanDay(day, ZONE)
    const [heavy = []] = await benches()
    await repos.workoutExercises.remove(heavy[0]?.workoutExerciseId ?? '')
    const { slot } = await slotOf(BARBELL)
    const state = (await loadActive(session))?.slots.find((other) => other.slot.id === slot.id)
    expect(state?.previous.map(({ weightKg }) => weightKg)).toEqual([50, 50])
    expect((await session.addSet(slot.id)).weightKg).toBe(50)
  })

  it('keeps both slots apart after an undone swap of one with its first set deleted', async () => {
    const day = await heavyLightDay()
    await logDay(day, [80, 5], [50, 11])
    await session.startFromPlanDay(day, ZONE)
    const [, light = []] = await benches()
    await repos.workoutSets.remove(light[0]?.id ?? '')
    const swap = await session.swapExercise(light[0]?.workoutExerciseId ?? '', DUMBBELL)
    await session.undoSwap(swap)
    const state = await loadActive(session)
    const last = state?.slots
      .filter(({ slot }) => slot.exerciseId === BARBELL)
      .map(({ previous }) => previous.map(({ weightKg }) => weightKg))
    expect(last).toEqual([
      [80, 80],
      [50, 50],
    ])
  })

  it('starts a day with the exercise once from the light slot when only that was done', async () => {
    const day = await heavyLightDay()
    await logDay(day, [80, 5], [50, 11])
    await logDay(day, null, [55, 11])
    const workout = await session.start(ZONE)
    await session.addExercise(workout.id, BARBELL)
    expect(await weights()).toEqual([[55]])
  })

  it('starts both from the only slot of last time', async () => {
    const earlier = await session.start(ZONE)
    await session.addExercise(earlier.id, BARBELL)
    await complete((await slotOf(BARBELL)).sets[0]?.id ?? '', 60, 8)
    await session.finish(earlier.id)
    advance(86_400_000)
    await session.startFromPlanDay(await heavyLightDay(), ZONE)
    expect(await weights()).toEqual([
      [60, 60],
      [60, 60],
    ])
  })

  it('keeps a heavy slot split by a swap in one piece, today and last time', async () => {
    const day = await heavyLightDay()
    const swapped = async () => {
      const workout = await session.startFromPlanDay(day, ZONE)
      const [first] = (await benches())[0] ?? []
      await complete(first?.id ?? '', 80, 5)
      await completeNext(ROW)
      await session.swapExercise((await slotOf(ROW)).slot.id, DUMBBELL)
      return workout
    }
    const workout = await swapped()
    const [, later = [], light = []] = await benches()
    for (const { id } of later) await complete(id, 75, 5)
    for (const { id } of light) await complete(id, 50, 11)
    await session.finish(workout.id)
    advance(86_400_000)

    await swapped()
    expect(await weights()).toEqual([[80], [75], [50, 50]])
    const state = await loadActive(session)
    const previous = state?.slots
      .filter(({ slot }) => slot.exerciseId === BARBELL)
      .map((slot) => slot.previous.map(({ weightKg }) => weightKg))
    expect(previous).toEqual([[80, 75], [75], [50, 50]])
  })
})
