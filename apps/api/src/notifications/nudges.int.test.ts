import { randomBytes, randomUUID } from 'node:crypto'

import { type Locale, type NotificationMessage, uuidv7 } from '@gainframe/shared'
import { eq } from 'drizzle-orm'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { createDatabase, createPool } from '../db/client.ts'
import {
  bodyMetrics,
  factCorrections,
  mealItems,
  meals,
  nudges,
  planDays,
  profiles,
  workouts,
  workoutSets,
} from '../db/schema.ts'
import { parseDatabaseUrl } from '../env.ts'
import { createLogger } from '../log.ts'
import { runNudges } from './nudges.ts'
import { saveSubscription } from './subscriptions.ts'
import type { PushTarget, SendNotification } from './web-push.ts'

const log = createLogger({ release: 'test', write: () => undefined })
const pool = createPool(parseDatabaseUrl(process.env), log)
const db = createDatabase(pool)

// 18:30 in Kuala Lumpur (UTC+8) on Friday 4 December.
const EVENING = new Date('2026-12-04T10:30:00.000Z')
const TODAY = '2026-12-04'
const KL = 'Asia/Kuala_Lumpur'

const sent: { target: PushTarget; message: NotificationMessage; ttlS: number }[] = []
const send: SendNotification = (target, message, { ttlS }) => {
  sent.push({ target, message, ttlS })
  return Promise.resolve('sent')
}

beforeEach(() => {
  sent.length = 0
})

afterAll(async () => {
  await pool.end()
})

const run = (now: Date) => runNudges({ db, send, log, now })

function row(userId: string) {
  const at = '2026-12-04T01:00:00.000Z'
  return {
    // As the device makes it: the rows are parsed with the shared schemas.
    id: uuidv7(EVENING.getTime(), randomBytes(10)),
    userId,
    createdAt: at,
    updatedAt: at,
    deletedAt: null,
    serverVersion: 1,
  }
}

async function device(userId: string, locale?: Locale) {
  const endpoint = `https://web.push.apple.com/${randomBytes(16).toString('base64url')}`
  await saveSubscription(
    db,
    userId,
    {
      endpoint,
      keys: {
        p256dh: randomBytes(65).toString('base64url'),
        auth: randomBytes(16).toString('base64url'),
      },
      appUrl: 'https://app.test/',
      ...(locale === undefined ? {} : { locale }),
    },
    EVENING,
  )
  return endpoint
}

interface Day {
  timeZone?: string | null
  // Completed working sets in the day's workout.
  sets?: number
  proteinG?: number
  // 1.6 g per kg of the 75 kg weigh-in: a 120 g target.
  targetPerKg?: number
  workoutEndedAt?: string | null
  setsCompletedAt?: string
  dayName?: string | null
  locale?: Locale
}

/** A user with a device, a profile, a weigh-in, and the day's workout and meal. */
async function seed(day: Day = {}) {
  const userId = `user-${randomUUID()}`
  const endpoint = await device(userId, day.locale)
  await db.insert(profiles).values({
    ...row(userId),
    proteinMode: 'perKg',
    proteinValue: day.targetPerKg ?? 1.6,
    kcalTarget: 2800,
    timeZone: day.timeZone === undefined ? KL : day.timeZone,
  })
  await db.insert(bodyMetrics).values({
    ...row(userId),
    measuredAt: '2026-12-03T23:00:00.000Z',
    localDate: '2026-12-04',
    weightKg: 75,
    source: 'manual',
  })
  const planDay = { ...row(userId), planId: randomUUID(), name: day.dayName ?? '腿', position: 0 }
  await db.insert(planDays).values(planDay)
  const workout = {
    ...row(userId),
    startedAt: '2026-12-04T08:00:00.000Z',
    endedAt: day.workoutEndedAt === undefined ? '2026-12-04T09:15:00.000Z' : day.workoutEndedAt,
    planDayId: day.dayName === null ? null : planDay.id,
    localDate: TODAY,
  }
  await db.insert(workouts).values(workout)
  const count = day.sets ?? 16
  if (count > 0) {
    await db.insert(workoutSets).values(
      Array.from({ length: count }, (_, position) => ({
        ...row(userId),
        workoutExerciseId: randomUUID(),
        workoutId: workout.id,
        exerciseId: randomUUID(),
        position,
        kind: 'working',
        weightKg: 60,
        reps: 8,
        completedAt: day.setsCompletedAt ?? '2026-12-04T09:00:00.000Z',
      })),
    )
  }
  const meal = {
    ...row(userId),
    eatenAt: '2026-12-04T05:00:00.000Z',
    localDate: TODAY,
    mealType: 'lunch',
  }
  await db.insert(meals).values(meal)
  await db.insert(mealItems).values({
    ...row(userId),
    mealId: meal.id,
    position: 0,
    name: 'Chicken rice',
    grams: 350,
    proteinG: day.proteinG ?? 50,
    kcal: 600,
    source: 'manual',
  })
  return { userId, endpoint }
}

const sentTo = (endpoint: string) =>
  sent.filter(({ target }) => target.endpoint === endpoint).map(({ message }) => message)

describe('runNudges', () => {
  it('pushes the evening protein nudge once a day, naming the session and the gap', async () => {
    const { userId, endpoint } = await seed()
    await run(EVENING)
    // Target 120 g, 50 g eaten: 70 g to go.
    expect(sentTo(endpoint)).toEqual([
      expect.objectContaining({
        notification: {
          title: '睡前把蛋白补上',
          body: '今天练了腿 · 16 组 · 还差 70 g 蛋白质',
          navigate: 'https://app.test/',
        },
      }),
    ])
    const [nudge] = await db.select().from(nudges).where(eq(nudges.userId, userId))
    expect(nudge).toMatchObject({ rule: 'protein_after_session', localDate: TODAY })

    sent.length = 0
    await run(new Date('2026-12-04T11:00:00.000Z'))
    expect(sentTo(endpoint)).toEqual([])
  })

  it("writes in the device's language", async () => {
    const { endpoint } = await seed({ locale: 'en', dayName: null })
    await run(EVENING)
    expect(sentTo(endpoint).map(({ notification }) => notification.body)).toEqual([
      '16 working sets today · 70 g protein to go',
    ])
  })

  it("waits for the user's own evening and stops at 21:00", async () => {
    const { endpoint } = await seed()
    // 17:30 in Kuala Lumpur.
    await run(new Date('2026-12-04T09:30:00.000Z'))
    // 18:30 in Kuala Lumpur is 10:30 in London.
    const london = await seed({ timeZone: 'Europe/London' })
    await run(EVENING)
    expect(sentTo(london.endpoint)).toEqual([])
    // 21:00 in Kuala Lumpur.
    const late = await seed()
    await run(new Date('2026-12-04T13:00:00.000Z'))
    expect(sentTo(late.endpoint)).toEqual([])
    expect(sentTo(endpoint)).toHaveLength(1)
  })

  it('waits longer for a user who usually starts late, up to 23:00', async () => {
    const { userId, endpoint } = await seed()
    // Another user's start time does not move this user's evening.
    await db.insert(factCorrections).values({
      ...row(`user-${randomUUID()}`),
      correction: { fact: 'startTime', hour: 20, minute: 0 },
    })
    // 21:30 in Kuala Lumpur.
    const late = new Date('2026-12-04T13:30:00.000Z')
    await run(late)
    expect(sentTo(endpoint)).toEqual([])

    await db.insert(factCorrections).values({
      ...row(userId),
      correction: { fact: 'startTime', hour: 20, minute: 0 },
    })
    // 23:00 in Kuala Lumpur.
    await run(new Date('2026-12-04T15:00:00.000Z'))
    expect(sentTo(endpoint)).toEqual([])
    await run(late)
    expect(sentTo(endpoint)).toHaveLength(1)
    // Kept for a phone that is off until midnight, not into the night.
    expect(sent.find(({ target }) => target.endpoint === endpoint)?.ttlS).toBe(2.5 * 3600)
  })

  it('stays quiet without a time zone, after a light session, with a small gap or mid-workout', async () => {
    const users = await Promise.all([
      seed({ timeZone: null }),
      seed({ sets: 11 }),
      seed({ proteinG: 95 }),
      // Still lifting: the last set was 15 minutes ago.
      seed({ workoutEndedAt: null, setsCompletedAt: '2026-12-04T10:05:00.000Z' }),
    ])
    await run(new Date('2026-12-04T10:20:00.000Z'))
    for (const { endpoint } of users) expect(sentTo(endpoint)).toEqual([])
  })

  it('treats a workout left open for over 30 minutes as finished', async () => {
    const { endpoint } = await seed({ workoutEndedAt: null })
    await run(EVENING)
    expect(sentTo(endpoint)).toHaveLength(1)
  })

  it("counts only the user's own rows", async () => {
    const { userId, endpoint } = await seed({ proteinG: 10 })
    // Another user's meal on the same day, with the first user's meal id.
    const [mine] = await db.select().from(meals).where(eq(meals.userId, userId))
    const other = `user-${randomUUID()}`
    await db.insert(mealItems).values({
      ...row(other),
      mealId: mine?.id ?? randomUUID(),
      position: 1,
      name: 'Protein shake',
      grams: 300,
      proteinG: 200,
      kcal: 400,
      source: 'manual',
    })
    await run(EVENING)
    expect(sentTo(endpoint).map(({ notification }) => notification.body)).toEqual([
      '今天练了腿 · 16 组 · 还差 110 g 蛋白质',
    ])
  })
})
