import { randomBytes } from 'node:crypto'

import { BUILT_IN_EXERCISES, localDateSchema, uuidv7 } from '@gainframe/shared'
import { afterAll, describe, expect, it } from 'vitest'

import { createDatabase, createPool } from '../db/client.ts'
import {
  exerciseUnits,
  planDays,
  planItems,
  plans,
  workoutExercises,
  workouts,
  workoutSets,
} from '../db/schema.ts'
import { parseDatabaseUrl } from '../env.ts'
import { createLogger } from '../log.ts'
import { runCoachTool } from './toolbox.ts'
import { coachToolContext } from './tools.ts'

const log = createLogger({ release: 'test', write: () => undefined })
const pool = createPool(parseDatabaseUrl(process.env), log)
const db = createDatabase(pool)

const NOW = new Date('2026-12-02T12:00:00.000Z')
const TODAY = localDateSchema.parse('2026-12-02')
const id = () => uuidv7(NOW.getTime(), randomBytes(10))

const builtIn = (nameEn: string) => {
  const found = BUILT_IN_EXERCISES.find((exercise) => exercise.nameEn === nameEn)
  if (found === undefined) throw new Error(`no ${nameEn}`)
  return found
}
const bench = builtIn('Barbell bench press')
const pulldown = builtIn('Lat pulldown')
const pushUp = builtIn('Push-up')

afterAll(async () => {
  await pool.end()
})

function row(userId: string) {
  const at = '2026-10-01T01:00:00.000Z'
  return { id: id(), userId, createdAt: at, updatedAt: at, deletedAt: null, serverVersion: 1 }
}

/**
 * A user with a two-day plan (the second day ends in a superset) and a bench
 * press, shown in pounds, that peaked on 4 November (80 kg × 8) and stayed
 * below it since; each workout followed the plan's first day. `planName`
 * tells two users apart.
 */
async function seed(planName: string) {
  const userId = `user-${id()}`
  const plan = { ...row(userId), name: planName, activatedAt: '2026-10-01T01:00:00.000Z' }
  const push = { ...row(userId), planId: plan.id, name: `${planName} push`, position: 0 }
  const pull = { ...row(userId), planId: plan.id, name: `${planName} pull`, position: 1 }
  await db.insert(plans).values([plan, { ...row(userId), name: 'Old', activatedAt: null }])
  await db.insert(planDays).values([push, pull])
  const item = { ...row(userId), planId: plan.id, repsMin: 6, repsMax: 10, note: null }
  await db.insert(planItems).values(
    [
      { ...item, planDayId: push.id, exerciseId: bench.id, position: 0, supersetGroup: null },
      { ...item, planDayId: push.id, exerciseId: pushUp.id, position: 1, supersetGroup: null },
      { ...item, planDayId: pull.id, exerciseId: pulldown.id, position: 0, supersetGroup: 0 },
      { ...item, planDayId: pull.id, exerciseId: pushUp.id, position: 1, supersetGroup: 0 },
    ].map((values) => ({
      ...values,
      id: id(),
      targetSets: 3,
      restS: values.position === 0 ? 120 : null,
    })),
  )
  await db.insert(exerciseUnits).values({ ...row(userId), exerciseId: bench.id, weightUnit: 'lb' })
  const days: [string, number[]][] = [
    ['2026-10-28', [8]],
    ['2026-11-04', [8, 7]],
    ['2026-11-11', [7, 6]],
    ['2026-11-18', [6, 6]],
    ['2026-11-25', [7, 6]],
    ['2026-12-01', [6, 6]],
  ]
  for (const [localDate, reps] of days) {
    const workout = {
      ...row(userId),
      startedAt: `${localDate}T02:00:00.000Z`,
      endedAt: `${localDate}T03:00:00.000Z`,
      planDayId: push.id,
      localDate,
    }
    const slot = { ...row(userId), workoutId: workout.id, exerciseId: bench.id, position: 0 }
    await db.insert(workouts).values(workout)
    await db.insert(workoutExercises).values(slot)
    await db.insert(workoutSets).values([
      {
        ...row(userId),
        workoutExerciseId: slot.id,
        workoutId: workout.id,
        exerciseId: bench.id,
        position: 0,
        kind: 'warmup',
        weightKg: 40,
        reps: 10,
        completedAt: `${localDate}T02:10:00.000Z`,
      },
      ...reps.map((count, index) => ({
        ...row(userId),
        workoutExerciseId: slot.id,
        workoutId: workout.id,
        exerciseId: bench.id,
        position: index + 1,
        kind: 'working',
        weightKg: localDate === '2026-10-28' ? 77.5 : 80,
        reps: count,
        completedAt: `${localDate}T02:30:00.000Z`,
      })),
    ])
  }
  return userId
}

const call = (userId: string, name: string, input: unknown) =>
  runCoachTool(coachToolContext({ db, userId, today: TODAY, locale: 'en' }), { name, input })

describe('coach tools', () => {
  it('returns the last two weeks of workouts with plan days and top sets in the user unit', async () => {
    const userId = await seed('Mine')
    const result = await call(userId, 'get_workouts', {})
    expect(result).toMatchObject({
      ok: true,
      value: { from: '2026-11-19', workoutCount: 2, omitted: 0 },
    })
    if (!result.ok) return
    expect(result.value).toMatchObject({
      workouts: [
        {
          date: '2026-12-01',
          planDay: 'Mine push',
          durationMin: 60,
          setsDone: 3,
          exercises: [
            {
              exerciseId: bench.id,
              name: 'Barbell bench press',
              unit: 'lb',
              workingSets: 2,
              topSet: { weight: 176.4, reps: 6 },
            },
          ],
        },
        { date: '2026-11-25' },
      ],
    })
  })

  it('finds an exercise by its Chinese name and reports its plateau', async () => {
    const userId = await seed('Mine')
    const result = await call(userId, 'get_exercise_progress', { exercise: '卧推', weeks: 4 })
    expect(result).toMatchObject({
      ok: true,
      value: {
        found: true,
        exercise: { id: bench.id, unit: 'lb' },
        measure: 'e1rm',
        workoutsAllTime: 6,
        first: { date: '2026-10-28', weight: 170.9, reps: 8 },
        best: { date: '2026-11-04', weight: 176.4, reps: 8 },
        from: '2026-11-05',
        plateau: { weeksFlat: 4, workoutsSinceBest: 4 },
      },
    })
    if (!result.ok) return
    expect(result.value).toMatchObject({ points: [{ date: '2026-11-11' }, {}, {}, {}] })
  })

  it('says when no trained exercise matches', async () => {
    const userId = await seed('Mine')
    expect(await call(userId, 'get_exercise_progress', { exercise: 'squat' })).toMatchObject({
      ok: true,
      value: { found: false },
    })
  })

  it('returns the current plan with the next day, rests and superset labels', async () => {
    const userId = await seed('Mine')
    const result = await call(userId, 'get_plans', {})
    expect(result).toEqual({
      ok: true,
      value: {
        current: {
          name: 'Mine',
          nextDay: 'Mine pull',
          days: [
            {
              name: 'Mine push',
              exercises: [
                expect.objectContaining({ exerciseId: bench.id, restS: 120, superset: null }),
                expect.objectContaining({ exerciseId: pushUp.id, restS: pushUp.defaultRestS }),
              ],
            },
            {
              name: 'Mine pull',
              exercises: [
                expect.objectContaining({ name: 'Lat pulldown', sets: 3, superset: 'A1' }),
                expect.objectContaining({ repsMin: 6, repsMax: 10, superset: 'A2' }),
              ],
            },
          ],
        },
        otherPlans: ['Old'],
      },
    })
  })

  it("never returns another user's rows", async () => {
    await seed('Theirs')
    const userId = `user-${id()}`
    const results = await Promise.all([
      call(userId, 'get_workouts', { days: 90 }),
      call(userId, 'get_exercise_progress', { exercise: bench.id }),
      call(userId, 'get_plans', {}),
    ])
    expect(results).toMatchObject([
      { ok: true, value: { from: '2026-09-04', workoutCount: 0, omitted: 0, workouts: [] } },
      { ok: true, value: { found: false } },
      { ok: true, value: { current: null, otherPlans: [] } },
    ])
  })

  it('rejects a user ID among the parameters', async () => {
    const userId = await seed('Mine')
    const other = await seed('Theirs')
    const result = await call(userId, 'get_plans', { userId: other })
    expect(result).toMatchObject({ ok: false })
  })
})
