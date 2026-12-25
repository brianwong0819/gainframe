import { randomBytes } from 'node:crypto'

import { BUILT_IN_EXERCISES, localDateSchema, uuidv7 } from '@gainframe/shared'
import { afterAll, describe, expect, it } from 'vitest'

import { createDatabase, createPool } from '../db/client.ts'
import {
  bodyMetrics,
  exercises,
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

// How the tools read the three log types (M6-06): a hold has a time and no
// reps, a cardio set a time, distance, level and energy.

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
const pushUp = builtIn('Push-up')
const plank = builtIn('Plank')
const climber = builtIn('Stair climber')

afterAll(async () => {
  await pool.end()
})

function row(userId: string) {
  const at = '2026-10-01T01:00:00.000Z'
  return { id: id(), userId, createdAt: at, updatedAt: at, deletedAt: null, serverVersion: 1 }
}

interface Done {
  weightKg?: number
  reps?: number
  durationS?: number
  distanceM?: number
  level?: number
  energyKcal?: number
  kind?: 'warmup' | 'working'
}

/**
 * A user who did each of three built-in and three custom exercises (one of
 * each log type) on two days, holds a plan of them, and weighed 60 kg. The
 * custom cardio is logged in pounds, so its distance reads in miles.
 */
async function seed() {
  const userId = `user-${id()}`
  const custom = (nameEn: string, logType: string, equipment: string) => ({
    ...row(userId),
    nameZh: null,
    nameEn,
    muscle: logType === 'cardio' ? 'full_body' : 'core',
    secondaryMuscles: [],
    equipment,
    defaultRestS: 90,
    cues: null,
    logType,
  })
  const press = custom('Garage press', 'weight_reps', 'barbell')
  const hang = custom('Towel hang', 'duration', 'bodyweight')
  const rower = custom('Old rower', 'cardio', 'machine')
  await db.insert(exercises).values([press, hang, rower])
  await db.insert(exerciseUnits).values({ ...row(userId), exerciseId: rower.id, weightUnit: 'lb' })
  await db.insert(bodyMetrics).values({
    ...row(userId),
    measuredAt: '2026-11-01T00:00:00.000Z',
    localDate: '2026-11-01',
    weightKg: 60,
    source: 'manual',
  })

  const logged = async (localDate: string, lifts: [string, Done[]][]) => {
    const workout = {
      ...row(userId),
      startedAt: `${localDate}T02:00:00.000Z`,
      endedAt: `${localDate}T03:00:00.000Z`,
      planDayId: null,
      localDate,
    }
    await db.insert(workouts).values(workout)
    for (const [position, [exerciseId, sets]] of lifts.entries()) {
      const slot = { ...row(userId), workoutId: workout.id, exerciseId, position }
      await db.insert(workoutExercises).values(slot)
      await db.insert(workoutSets).values(
        sets.map((set, index) => ({
          ...row(userId),
          workoutExerciseId: slot.id,
          workoutId: workout.id,
          exerciseId,
          position: index,
          kind: 'working',
          weightKg: 0,
          reps: 0,
          completedAt: `${localDate}T02:30:00.000Z`,
          ...set,
        })),
      )
    }
  }
  await logged('2026-11-24', [
    [bench.id, [{ weightKg: 60, reps: 8 }]],
    [press.id, [{ weightKg: 40, reps: 10 }]],
    [pushUp.id, [{ reps: 15 }]],
    [plank.id, [{ durationS: 45 }, { durationS: 30 }]],
    [hang.id, [{ durationS: 20 }]],
    [climber.id, [{ durationS: 1200, level: 6 }]],
    [rower.id, [{ durationS: 600, distanceM: 1609.344 }]],
  ])
  await logged('2026-12-01', [
    [bench.id, [{ weightKg: 62.5, reps: 8 }]],
    [press.id, [{ weightKg: 40, reps: 11 }]],
    [pushUp.id, [{ weightKg: 5, reps: 12 }]],
    [plank.id, [{ durationS: 60, weightKg: 10 }]],
    [hang.id, [{ durationS: 35 }]],
    [
      climber.id,
      [
        { durationS: 300, kind: 'warmup' },
        { durationS: 900, distanceM: 2000, energyKcal: 180 },
        { durationS: 600 },
      ],
    ],
    [rower.id, [{ durationS: 660, distanceM: 3218.688, level: 4 }]],
  ])

  const plan = { ...row(userId), name: 'Plan', activatedAt: '2026-10-01T01:00:00.000Z' }
  const day = { ...row(userId), planId: plan.id, name: 'All', position: 0 }
  await db.insert(plans).values(plan)
  await db.insert(planDays).values(day)
  await db.insert(planItems).values(
    [bench, plank, climber].map((exercise, position) => ({
      ...row(userId),
      planId: plan.id,
      planDayId: day.id,
      exerciseId: exercise.id,
      position,
      targetSets: 1,
      repsMin: 8,
      repsMax: 12,
      restS: null,
      supersetGroup: null,
      note: null,
    })),
  )
  return { userId, press, hang, rower }
}

const call = async (userId: string, name: string, input: unknown) => {
  const context = coachToolContext({ db, userId, today: TODAY, locale: 'en' })
  const result = await runCoachTool(context, { name, input })
  if (!result.ok) throw new Error(result.error)
  return result.value
}

describe('coach tools by log type', () => {
  it('gives each exercise of a workout in the figures of its log type', async () => {
    const { userId, press, hang, rower } = await seed()
    const value = await call(userId, 'get_workouts', {})
    expect(value).toMatchObject({ workouts: [{ date: '2026-12-01' }, { date: '2026-11-24' }] })
    const { workouts: shown } = value as { workouts: { exercises: unknown[] }[] }
    expect(shown[0]?.exercises).toEqual([
      expect.objectContaining({
        exerciseId: bench.id,
        logType: 'weight_reps',
        topSet: { weight: 62.5, reps: 8 },
      }),
      expect.objectContaining({ exerciseId: press.id, topSet: { weight: 40, reps: 11 } }),
      expect.objectContaining({
        exerciseId: pushUp.id,
        weightIsAddedToBodyWeight: true,
        topSet: { weight: 5, reps: 12 },
      }),
      expect.objectContaining({
        exerciseId: plank.id,
        logType: 'duration',
        weightIsAddedToBodyWeight: true,
        topSet: { time: '1:00', weight: 10 },
      }),
      expect.objectContaining({ exerciseId: hang.id, topSet: { time: '0:35' } }),
      {
        exerciseId: climber.id,
        name: 'Stair climber',
        logType: 'cardio',
        workingSets: 2,
        record: false,
        sets: [
          {
            time: '15:00',
            distance: 2,
            distanceUnit: 'km',
            energyKcal: 180,
            energyEstimated: false,
          },
          { time: '10:00', energyKcal: expect.any(Number) as number, energyEstimated: true },
        ],
      },
      expect.objectContaining({
        exerciseId: rower.id,
        logType: 'cardio',
        // No MET for a custom exercise, so no energy.
        sets: [{ time: '11:00', distance: 2, distanceUnit: 'mi', level: 4 }],
      }),
    ])
    // Only a weight-and-reps set of a bodyweight exercise may add 0 kg.
    const timed = shown.flatMap(({ exercises }) =>
      (exercises as { logType: string }[]).filter(({ logType }) => logType !== 'weight_reps'),
    )
    expect(timed).toHaveLength(8)
    expect(JSON.stringify(timed)).not.toMatch(/"(weight|reps)":0[,}]|"reps"/)
  })

  it("follows a hold's longest time", async () => {
    const { userId, hang } = await seed()
    const value = await call(userId, 'get_exercise_progress', { exercise: 'plank' })
    expect(value).toMatchObject({
      found: true,
      exercise: { logType: 'duration', unit: 'kg', weightIsAddedToBodyWeight: true },
      measure: 'longestHold',
      workoutsAllTime: 2,
      first: { date: '2026-11-24', time: '0:45' },
      longest: { date: '2026-12-01', time: '1:00', weight: 10 },
      changeInSpanS: 15,
      points: [{ time: '0:45' }, { time: '1:00' }],
    })
    expect(JSON.stringify(value)).not.toMatch(/"(weight|reps)":0[,}]/)
    expect(await call(userId, 'get_exercise_progress', { exercise: hang.id })).toMatchObject({
      workoutsAllTime: 2,
      longest: { time: '0:35' },
      changeInSpanS: 15,
    })
  })

  it('follows the time and distance of cardio per workout', async () => {
    const { userId, rower } = await seed()
    const value = await call(userId, 'get_exercise_progress', { exercise: 'stair climber' })
    expect(value).toMatchObject({
      exercise: { logType: 'cardio', distanceUnit: 'km' },
      measure: 'timeAndDistance',
      workoutsAllTime: 2,
      longest: { date: '2026-12-01', time: '25:00' },
    })
    // The warm-up is left out, and one set without a distance leaves the total out.
    expect((value as { points: unknown[] }).points).toEqual([
      { date: '2026-11-24', time: '20:00' },
      { date: '2026-12-01', time: '25:00' },
    ])
    expect(await call(userId, 'get_exercise_progress', { exercise: rower.id })).toMatchObject({
      exercise: { distanceUnit: 'mi' },
      points: [
        { time: '10:00', distance: 1 },
        { time: '11:00', distance: 2 },
      ],
    })
  })

  it('keeps the strength view for weight and reps, built in or custom', async () => {
    const { userId, press } = await seed()
    expect(await call(userId, 'get_exercise_progress', { exercise: press.id })).toMatchObject({
      exercise: { logType: 'weight_reps' },
      measure: 'e1rm',
      workoutsAllTime: 2,
    })
    expect(await call(userId, 'get_exercise_progress', { exercise: 'push-up' })).toMatchObject({
      exercise: { logType: 'weight_reps', weightIsAddedToBodyWeight: true },
      measure: 'reps',
    })
  })

  it('leaves reps out of a planned hold, and reps and rest out of planned cardio', async () => {
    const { userId } = await seed()
    const value = await call(userId, 'get_plans', {})
    const { current } = value as { current: { days: { exercises: unknown[] }[] } }
    expect(current.days[0]?.exercises).toEqual([
      expect.objectContaining({ logType: 'weight_reps', repsMin: 8, repsMax: 12 }),
      {
        exerciseId: plank.id,
        name: 'Plank',
        logType: 'duration',
        sets: 1,
        restS: plank.defaultRestS,
        superset: null,
        note: null,
      },
      {
        exerciseId: climber.id,
        name: 'Stair climber',
        logType: 'cardio',
        sets: 1,
        superset: null,
        note: null,
      },
    ])
  })
})
