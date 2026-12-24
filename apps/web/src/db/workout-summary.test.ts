import { toLocalDate } from '@gainframe/shared'
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { createRepositories, type Repositories } from './repositories'
import { GainframeDb } from './schema'
import { loadActive } from './load-active'
import { createWorkoutSession, type WorkoutSession } from './workout-session'
import { loadWorkoutSummary } from './workout-summary'

const BENCH = '00000000-0000-7000-8000-000000000001'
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

function advance(minutes: number) {
  clock = new Date(clock.getTime() + minutes * 60_000)
}

// A finished workout of bench press with one set per entry of `sets`.
async function benchWorkout(sets: readonly [number, number][]) {
  const workout = await session.start(ZONE)
  const slot = await session.addExercise(workout.id, BENCH)
  const created = await loadActive(session)
  let setId = created?.slots[0]?.sets[0]?.id
  for (const [index, [weightKg, reps]] of sets.entries()) {
    if (index > 0) setId = (await session.addSet(slot.id)).id
    if (setId === undefined) throw new Error('No set')
    advance(3)
    await repos.workoutSets.update(setId, { weightKg, reps, completedAt: clock.toISOString() })
  }
  advance(10)
  await session.finish(workout.id)
  advance(24 * 60)
  return workout
}

// A finished workout of the plan day with its first set done at `weightKg` × 5.
async function dayWorkout(planDayId: string, weightKg: number) {
  const workout = await session.startFromPlanDay(planDayId, ZONE)
  const setId = (await loadActive(session))?.slots[0]?.sets[0]?.id
  if (setId === undefined) throw new Error('No set')
  advance(3)
  await repos.workoutSets.update(setId, { weightKg, reps: 5, completedAt: clock.toISOString() })
  await session.finish(workout.id)
  advance(24 * 60)
  return workout
}

describe('loadWorkoutSummary', () => {
  it('compares a day done again with the last real one, not one given up in its warm-up', async () => {
    const plan = await repos.plans.create({ name: 'Upper', activatedAt: null })
    const day = await repos.planDays.create({ planId: plan.id, name: 'Upper', position: 0 })
    await repos.planItems.create({
      planId: plan.id,
      planDayId: day.id,
      exerciseId: BENCH,
      position: 0,
      supersetGroup: null,
      targetSets: 1,
      repsMin: 8,
      repsMax: 12,
      restS: null,
      note: null,
    })
    await dayWorkout(day.id, 80)
    const givenUp = await dayWorkout(day.id, 40)
    const [set] = await db.workoutSets.where('workoutId').equals(givenUp.id).toArray()
    await repos.workoutSets.update(set?.id ?? '', { kind: 'warmup' })
    const again = await dayWorkout(day.id, 82.5)
    expect((await loadWorkoutSummary(db, again.id))?.previous?.volumeKg).toBe(80 * 5)
  })

  it('states the planned sets of a workout cut short and compares nothing with it', async () => {
    const plan = await repos.plans.create({ name: 'Upper', activatedAt: null })
    const day = await repos.planDays.create({ planId: plan.id, name: 'Upper', position: 0 })
    const item = await repos.planItems.create({
      planId: plan.id,
      planDayId: day.id,
      exerciseId: BENCH,
      position: 0,
      supersetGroup: null,
      targetSets: 2,
      repsMin: 5,
      repsMax: 8,
      restS: null,
      note: null,
    })
    await dayWorkout(day.id, 80)
    await repos.planItems.update(item.id, { targetSets: 5 })
    const short = await dayWorkout(day.id, 60)
    expect((await loadWorkoutSummary(db, short.id))?.summary.cutShort).toEqual({
      done: 1,
      total: 5,
    })

    // A lighter week plans three of the five sets; one is short of half, two are not.
    const today = toLocalDate(clock.toISOString(), ZONE)
    const week = await repos.lighterWeeks.create({ startsOn: today, endsOn: today })
    const lighter = await dayWorkout(day.id, 60)
    expect((await loadWorkoutSummary(db, lighter.id))?.summary.cutShort).toEqual({
      done: 1,
      total: 3,
    })
    const sets = await db.workoutSets.where('workoutId').equals(lighter.id).toArray()
    const toDo = sets.find(({ completedAt }) => completedAt === null)
    await repos.workoutSets.update(toDo?.id ?? '', { completedAt: clock.toISOString() })
    expect((await loadWorkoutSummary(db, lighter.id))?.summary.cutShort).toBeNull()
    await repos.lighterWeeks.remove(week.id)
    await repos.workouts.remove(lighter.id)

    // The next full workout is compared with the last full one.
    await repos.planItems.update(item.id, { targetSets: 2 })
    const full = await dayWorkout(day.id, 85)
    expect(await loadWorkoutSummary(db, full.id)).toMatchObject({
      previous: { volumeKg: 80 * 5 },
      summary: { cutShort: null },
    })
  })

  it('summarises a finished workout against the earlier ones', async () => {
    await benchWorkout([[80, 5]])
    const second = await benchWorkout([
      [85, 5],
      [80, 5],
    ])
    const state = await loadWorkoutSummary(db, second.id)
    expect(state?.summary.durationS).toBe(16 * 60)
    expect(state?.summary.volumeKg).toBe(85 * 5 + 80 * 5)
    expect(state?.summary.recordCount).toBe(1)
    expect(state?.summary.exercises[0]?.record?.set.weightKg).toBe(85)
  })

  it('does not compare with later or deleted workouts', async () => {
    const first = await benchWorkout([[80, 5]])
    const deleted = await benchWorkout([[100, 5]])
    await repos.workouts.remove(deleted.id)
    await benchWorkout([[120, 5]])
    const state = await loadWorkoutSummary(db, first.id)
    expect(state?.summary.recordCount).toBe(0)
    const later = await benchWorkout([[90, 5]])
    expect((await loadWorkoutSummary(db, later.id))?.summary.recordCount).toBe(0)
  })

  it('is null for a missing or deleted workout', async () => {
    const workout = await benchWorkout([[80, 5]])
    await repos.workouts.remove(workout.id)
    expect(await loadWorkoutSummary(db, workout.id)).toBeNull()
  })

  it('carries the last time the same plan day was done', async () => {
    const plan = await repos.plans.create({ name: 'Push Pull Legs', activatedAt: null })
    const day = await repos.planDays.create({ planId: plan.id, name: 'Push', position: 0 })
    await repos.planItems.create({
      planId: plan.id,
      planDayId: day.id,
      exerciseId: BENCH,
      position: 0,
      supersetGroup: null,
      targetSets: 1,
      repsMin: 5,
      repsMax: 8,
      restS: null,
      note: null,
    })
    const first = await dayWorkout(day.id, 80)
    // A workout started empty is not the same day, even with the same exercise.
    const empty = await benchWorkout([[90, 5]])
    const second = await dayWorkout(day.id, 85)

    expect((await loadWorkoutSummary(db, first.id))?.previous).toBeNull()
    expect((await loadWorkoutSummary(db, empty.id))?.previous).toBeNull()
    expect((await loadWorkoutSummary(db, second.id))?.previous?.volumeKg).toBe(80 * 5)

    // In a lighter week the second one is compared with nothing, and the next
    // full workout with the first.
    const { localDate } = second
    const week = await repos.lighterWeeks.create({ startsOn: localDate, endsOn: localDate })
    const third = await dayWorkout(day.id, 90)
    expect(await loadWorkoutSummary(db, second.id)).toMatchObject({ previous: null, lighter: true })
    expect(await loadWorkoutSummary(db, third.id)).toMatchObject({
      previous: { volumeKg: 80 * 5 },
      lighter: false,
    })
    await repos.lighterWeeks.remove(week.id)
    expect((await loadWorkoutSummary(db, third.id))?.previous?.volumeKg).toBe(85 * 5)

    await repos.workouts.remove(first.id)
    expect((await loadWorkoutSummary(db, second.id))?.previous).toBeNull()
  })
})
