import { randomBytes } from 'node:crypto'

import { BUILT_IN_EXERCISES, localDateSchema, uuidv7 } from '@gainframe/shared'
import { and, eq } from 'drizzle-orm'
import { afterAll, describe, expect, it } from 'vitest'

import { createDatabase, createPool } from '../db/client.ts'
import {
  bodyMeasurements,
  bodyMetrics,
  exerciseUnits,
  factCorrections,
  mealItems,
  meals,
  planDays,
  planItems,
  plans,
  lighterWeeks,
  plateauAnalyses,
  profiles,
  weightGoals,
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
 * below it since, with a stored analysis of that plateau; each workout
 * followed the plan's first day. A weigh-in every other day from 5 November,
 * 0.1 kg up each time; from 25 November, two meals a day of 50 g protein and
 * 1,400 kcal on odd days of the month and 30 g on even ones; a goal of 63 kg.
 * `planName` tells two users apart.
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
  await db.insert(profiles).values({
    ...row(userId),
    proteinMode: 'fixed',
    proteinValue: 130,
    kcalTarget: 2800,
    phase: 'bulk',
    timeZone: 'Asia/Kuala_Lumpur',
  })
  for (let day = 0; day < 14; day++) {
    const localDate = new Date(Date.UTC(2026, 10, 5 + day * 2)).toISOString().slice(0, 10)
    await db.insert(bodyMetrics).values({
      ...row(userId),
      measuredAt: `${localDate}T00:00:00.000Z`,
      localDate,
      weightKg: 60 + day * 0.1,
      source: 'manual',
    })
  }
  await db.insert(weightGoals).values({ ...row(userId), goalKg: 63, startKg: 60 })
  for (const [localDate, waist, arm] of [
    ['2026-11-04', 75, 30],
    ['2026-12-02', 75.5, 31],
  ] as const) {
    const measured = { measuredAt: `${localDate}T00:00:00.000Z`, localDate }
    await db.insert(bodyMeasurements).values([
      { ...row(userId), ...measured, site: 'waist', valueCm: waist },
      { ...row(userId), ...measured, site: 'leftArm', valueCm: arm },
    ])
  }
  for (let date = 25; date <= 32; date++) {
    const localDate = new Date(Date.UTC(2026, 10, date)).toISOString().slice(0, 10)
    for (let meal = 0; meal < 2; meal++) {
      const eaten = { ...row(userId), eatenAt: `${localDate}T04:00:00.000Z`, localDate }
      await db.insert(meals).values({ ...eaten, mealType: meal === 0 ? 'lunch' : 'dinner' })
      await db.insert(mealItems).values({
        ...row(userId),
        mealId: eaten.id,
        position: 0,
        name: 'Chicken rice',
        grams: 300,
        proteinG: date % 2 === 1 ? 50 : 30,
        kcal: 1400,
        source: 'manual',
      })
    }
  }
  await db.insert(plateauAnalyses).values({
    ...row(userId),
    exerciseId: bench.id,
    bestDate: '2026-11-04',
    localDate: '2026-12-01',
    snapshot: {
      exerciseId: bench.id,
      bestDate: '2026-11-04',
      measure: 'e1rm',
      advice: 'moreSets',
      adviceReason: null,
      muscle: 'chest',
      zones: { chest: 'low' },
      phase: 'bulk',
      facts: { weeks_flat: { value: 4, unit: 'weeks' }, add_sets: { value: 2, unit: 'sets' } },
    },
    analysis: {
      zh: { why: '停了 {weeks_flat}。', next: '每周加 {add_sets}。' },
      en: { why: 'Flat for {weeks_flat}.', next: 'Add {add_sets} a week.' },
    },
    model: 'test',
    promptVersion: 1,
  })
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

  it('names the same plan day again after a workout cut short', async () => {
    const userId = await seed('Mine')
    const [latest] = await db
      .select()
      .from(workouts)
      .where(and(eq(workouts.userId, userId), eq(workouts.localDate, '2026-12-01')))
    if (latest === undefined) throw new Error('no workout')
    const [slot] = await db
      .update(workoutExercises)
      .set({ repsMin: 6, repsMax: 10 })
      .where(eq(workoutExercises.workoutId, latest.id))
      .returning()
    if (slot === undefined) throw new Error('no slot')
    // Two sets were done: of four planned that is half, of five it is not.
    const toDo = (position: number) => ({
      ...row(userId),
      workoutExerciseId: slot.id,
      workoutId: latest.id,
      exerciseId: bench.id,
      position,
      kind: 'working',
      weightKg: 80,
      reps: 6,
      completedAt: null,
    })
    await db.insert(workoutSets).values([toDo(3), toDo(4)])
    expect(await call(userId, 'get_plans', {})).toMatchObject({
      value: { current: { nextDay: 'Mine pull' } },
    })
    await db.insert(workoutSets).values(toDo(5))
    expect(await call(userId, 'get_plans', {})).toMatchObject({
      value: { current: { nextDay: 'Mine push' } },
    })
  })

  it('sums the food log and leaves today out of the averages', async () => {
    const userId = await seed('Mine')
    const result = await call(userId, 'get_nutrition_summary', { days: 2 })
    expect(result).toEqual({
      ok: true,
      value: {
        from: '2026-11-30',
        phase: 'bulk',
        targets: { proteinG: 130, proteinMetFromG: 123.5, kcal: 2800 },
        days: [
          { date: '2026-11-30', proteinG: 60, kcal: 2800, meals: 2 },
          { date: '2026-12-01', proteinG: 100, kcal: 2800, meals: 2 },
          { date: '2026-12-02', proteinG: 60, kcal: 2800, meals: 2 },
        ],
        fullDays: 2,
        leftOutDays: 0,
        averageProteinG: 80,
        averageKcal: 2800,
        judgedDays: 2,
        proteinMetDays: 0,
        onTargetDays: 0,
      },
    })
  })

  it('returns weekly weight averages and the rate against the phase', async () => {
    const userId = await seed('Mine')
    const result = await call(userId, 'get_weight_trend', { weeks: 2 })
    expect(result).toMatchObject({
      ok: true,
      value: {
        phase: 'bulk',
        weighIns: 14,
        first: { date: '2026-11-05', weightKg: 60 },
        latest: { date: '2026-12-01', weightKg: 61.3 },
        weeklyAverages: [
          { from: '2026-11-25', to: '2026-12-01', averageKg: 61.15 },
          { from: '2026-11-18', to: '2026-11-24', averageKg: 60.8 },
        ],
        weeklyRate: { kgPerWeek: 0.35 },
        goal: { goalKg: 63, progress: 'left', leftKg: 1.8, arrival: '2027-01' },
      },
    })
  })

  it('leaves a partly logged day out of the averages', async () => {
    const userId = await seed('Mine')
    // The dinner of 1 December, a full day of 100 g without it.
    await db
      .update(meals)
      .set({ deletedAt: '2026-12-02T00:00:00.000Z' })
      .where(
        and(
          eq(meals.userId, userId),
          eq(meals.localDate, '2026-12-01'),
          eq(meals.mealType, 'dinner'),
        ),
      )
    expect(await call(userId, 'get_nutrition_summary', { days: 2 })).toMatchObject({
      ok: true,
      value: {
        days: [
          { date: '2026-11-30', meals: 2 },
          { date: '2026-12-01', proteinG: 50, meals: 1, leftOut: true },
          { date: '2026-12-02', meals: 2 },
        ],
        fullDays: 1,
        leftOutDays: 1,
        averageProteinG: 60,
      },
    })
  })

  it('lists the stuck lift with its suggestion and stored analysis', async () => {
    const userId = await seed('Mine')
    const result = await call(userId, 'get_plateaus', {})
    expect(result).toMatchObject({
      ok: true,
      value: {
        plateaus: [
          {
            exerciseId: bench.id,
            unit: 'lb',
            best: { date: '2026-11-04', weight: 176.4, reps: 8 },
            weeksFlat: 4,
            workoutsSinceBest: 4,
            advice: { kind: 'moreSets' },
            analysis: { why: 'Flat for 4 weeks.', next: 'Add 2 sets a week.' },
          },
        ],
      },
    })
  })

  it('leaves out an analysis written before the lift went flat this time', async () => {
    const userId = await seed('Mine')
    await db
      .update(plateauAnalyses)
      .set({ localDate: '2026-11-03' })
      .where(eq(plateauAnalyses.userId, userId))
    expect(await call(userId, 'get_plateaus', {})).toMatchObject({
      ok: true,
      value: { plateaus: [{ exerciseId: bench.id, analysis: null }] },
    })
  })

  it("is quiet about the stuck lift during the user's own lighter week only", async () => {
    const [mine, theirs] = [await seed('Mine'), await seed('Theirs')]
    await db
      .insert(lighterWeeks)
      .values({ ...row(mine), startsOn: '2026-12-01', endsOn: '2026-12-07' })
    const lighterWeek = { from: '2026-12-01', to: '2026-12-07' }
    expect(await call(mine, 'get_plateaus', {})).toEqual({
      ok: true,
      value: { lighterWeek, plateaus: [] },
    })
    expect(await call(mine, 'get_exercise_progress', { exercise: bench.id })).toMatchObject({
      ok: true,
      value: { plateau: null, lighterWeek },
    })
    expect(await call(theirs, 'get_plateaus', {})).toMatchObject({
      ok: true,
      value: { lighterWeek: null, plateaus: [{ exerciseId: bench.id, lighterWeek: null }] },
    })
  })

  it('names the lighter week inside the span of a stuck lift', async () => {
    const userId = await seed('Mine')
    await db
      .insert(lighterWeeks)
      .values({ ...row(userId), startsOn: '2026-11-04', endsOn: '2026-11-10' })
    expect(await call(userId, 'get_plateaus', {})).toMatchObject({
      ok: true,
      value: {
        lighterWeek: null,
        plateaus: [
          {
            best: { date: '2026-11-04' },
            flatSince: '2026-11-11',
            weeksFlat: 3,
            lighterWeek: { from: '2026-11-04', to: '2026-11-10' },
          },
        ],
      },
    })
  })

  it("reads the learned facts with the user's correction over the log", async () => {
    const userId = await seed('Mine')
    await db.insert(factCorrections).values({
      ...row(userId),
      correction: { fact: 'startTime', hour: 7, minute: 30 },
    })
    const result = await call(userId, 'get_learned_facts', {})
    expect(result).toMatchObject({
      ok: true,
      value: {
        timeZone: 'Asia/Kuala_Lumpur',
        trainingDays: {
          status: 'known',
          value: { weekdays: ['Wednesday'] },
          basis: { unit: 'weeks', count: 5 },
        },
        startTime: {
          status: 'corrected',
          value: { time: '07:30' },
          learned: { status: 'known', value: { time: '10:00', steady: true } },
        },
        maintenanceEnergy: { status: 'learning', needs: { unit: 'fullDays', have: 7 } },
        weightGain: {
          status: 'known',
          value: { verdict: 'smallGain', armCm: 1, waistCm: 0.5 },
          basis: { unit: 'measureDays', from: '2026-11-04', to: '2026-12-02' },
        },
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
      call(userId, 'get_nutrition_summary', { days: 30 }),
      call(userId, 'get_weight_trend', {}),
      call(userId, 'get_plateaus', {}),
      call(userId, 'get_learned_facts', {}),
    ])
    expect(results).toMatchObject([
      { ok: true, value: { from: '2026-09-04', workoutCount: 0, omitted: 0, workouts: [] } },
      { ok: true, value: { found: false } },
      { ok: true, value: { current: null, otherPlans: [] } },
      { ok: true, value: { targets: null, fullDays: 0, averageProteinG: null } },
      { ok: true, value: { weighIns: 0, latest: null, weeklyAverages: [], goal: null } },
      { ok: true, value: { plateaus: [] } },
      {
        ok: true,
        value: {
          timeZone: 'UTC',
          trainingDays: { status: 'learning' },
          startTime: { status: 'learning', needs: { have: 0 } },
          weightGain: { status: 'learning', needs: { have: 0 } },
          usualBreakfast: { status: 'learning' },
        },
      },
    ])
  })

  it('rejects a user ID among the parameters', async () => {
    const userId = await seed('Mine')
    const other = await seed('Theirs')
    const result = await call(userId, 'get_plans', { userId: other })
    expect(result).toMatchObject({ ok: false })
  })
})
