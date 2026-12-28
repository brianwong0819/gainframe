import { afterAll, describe, expect, it } from 'vitest'

import { runCoachTool } from '../../src/coach/toolbox.ts'
import { coachToolContext } from '../../src/coach/tools.ts'
import { createDatabase, createPool } from '../../src/db/client.ts'
import { parseDatabaseUrl } from '../../src/env.ts'
import { createLogger } from '../../src/log.ts'
import { EVAL_TODAY, type EvalUser, evalUserDates, evalUserId, seedEvalUser } from './user.ts'

// The figures the coach eval's data questions expect in an answer come from
// these tool results; a change to the tools or the seed that moves them fails
// here, not in a paid eval run.

const log = createLogger({ release: 'test', write: () => undefined })
const pool = createPool(parseDatabaseUrl(process.env), log)
const db = createDatabase(pool)

afterAll(async () => {
  await pool.end()
})

const call = (name: string, input: unknown, user: EvalUser = 'steady') =>
  runCoachTool(
    coachToolContext({ db, userId: evalUserId(user), today: EVAL_TODAY, locale: 'en' }),
    {
      name,
      input,
    },
  )

describe('coach eval user', () => {
  it('reads back the story the eval questions ask about', async () => {
    await seedEvalUser(db)
    // Seeding twice replaces the rows instead of adding to them.
    await seedEvalUser(db)

    expect(await call('get_exercise_progress', { exercise: 'bench press' })).toMatchObject({
      ok: true,
      value: {
        found: true,
        workoutsAllTime: 8,
        first: { date: '2026-10-12', weight: 60, reps: 8 },
        best: { date: '2026-11-09', weight: 70, reps: 8 },
        plateau: { weeksFlat: 3, workoutsSinceBest: 3 },
      },
    })
    expect(await call('get_exercise_progress', { exercise: '深蹲' })).toMatchObject({
      ok: true,
      value: {
        found: true,
        first: { date: '2026-10-15', weight: 60, reps: 5 },
        best: { date: '2026-11-26', weight: 90, reps: 5 },
        plateau: null,
      },
    })
    expect(await call('get_exercise_progress', { exercise: 'deadlift' })).toMatchObject({
      ok: true,
      value: { found: false },
    })
    expect(await call('get_plateaus', {})).toMatchObject({
      ok: true,
      value: { plateaus: [{ best: { weight: 70, reps: 8 }, weeksFlat: 3 }] },
    })
    expect(await call('get_plans', {})).toMatchObject({
      ok: true,
      value: { current: { name: 'Upper / Lower', nextDay: 'Lower' }, otherPlans: [] },
    })
    const workouts = await call('get_workouts', { days: 14 })
    expect(workouts).toMatchObject({ ok: true, value: { workoutCount: 4 } })
    expect(workouts.ok && workouts.value).toMatchObject({
      workouts: [{ date: '2026-11-30', planDay: 'Upper' }, {}, {}, {}],
    })
    expect(await call('get_nutrition_summary', { days: 14 })).toMatchObject({
      ok: true,
      value: {
        phase: 'bulk',
        targets: { proteinG: 130, kcal: 2900 },
        averageProteinG: 95,
        averageKcal: 2500,
        proteinMetDays: 0,
      },
    })
    expect(await call('get_weight_trend', {})).toMatchObject({
      ok: true,
      value: {
        phase: 'bulk',
        first: { date: '2026-10-12', weightKg: 60 },
        latest: { date: '2026-11-29', weightKg: 60.64 },
        weeklyRate: { status: 'tooSlow' },
        goal: { goalKg: 62, progress: 'left', arrival: '2027-03' },
      },
    })
  })

  it('reads the learned facts the eval asks about', async () => {
    await seedEvalUser(db)
    expect(await call('get_learned_facts', {})).toMatchObject({
      ok: true,
      value: {
        trainingDays: { status: 'known', value: { weekdays: ['Monday', 'Thursday'] } },
        startTime: {
          status: 'corrected',
          value: { time: '19:30' },
          learned: { status: 'known', value: { time: '18:00', steady: true } },
        },
      },
    })
  })

  it('reads back the setbacks the eval asks about', async () => {
    await seedEvalUser(db, 'setback')
    expect(await call('get_weight_trend', {}, 'setback')).toMatchObject({
      ok: true,
      value: {
        weeklyRate: { kgPerWeek: -0.3, status: 'losing' },
        goal: { goalKg: 65, progress: 'left', arrival: 'notCloser' },
      },
    })
    expect(await call('get_learned_facts', {}, 'setback')).toMatchObject({
      ok: true,
      value: { weightGain: { status: 'known', value: { verdict: 'loss' } } },
    })
    const food = await call('get_nutrition_summary', { days: 14 }, 'setback')
    expect(food).toMatchObject({
      ok: true,
      value: {
        targets: { proteinG: 130, proteinMetFromG: 123.5 },
        fullDays: 10,
        leftOutDays: 4,
        averageProteinG: 125,
        averageKcal: 2500,
        judgedDays: 10,
        proteinMetDays: 10,
      },
    })
    // Yesterday, which a question names, was logged in full.
    expect(food.ok && food.value).toMatchObject({
      days: expect.arrayContaining([
        { date: '2026-12-01', proteinG: 125, kcal: 2500, meals: 3 },
      ]) as unknown,
    })
    const lighterWeek = { from: '2026-11-23', to: '2026-11-29' }
    expect(await call('get_plateaus', {}, 'setback')).toEqual({
      ok: true,
      value: { lighterWeek, plateaus: [] },
    })
    expect(
      await call('get_exercise_progress', { exercise: 'bench press' }, 'setback'),
    ).toMatchObject({
      ok: true,
      value: { best: { weight: 70, reps: 8 }, plateau: null, lighterWeek },
    })
  })

  it('names every day of the story among the dates an answer may cite', () => {
    const dates = evalUserDates()
    expect([...dates]).toContain('2026-10-12')
    expect([...dates]).toContain(EVAL_TODAY)
    expect([...dates]).not.toContain('2026-10-11')
    expect(dates.size).toBe(52)
  })
})
