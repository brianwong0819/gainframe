import { randomBytes } from 'node:crypto'

import {
  BUILT_IN_EXERCISES,
  fillFacts,
  type NotificationMessage,
  uuidv7,
  weeklyReportSchema,
  weeklySnapshotSchema,
} from '@gainframe/shared'
import { and, between, count, eq, isNotNull, sql } from 'drizzle-orm'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { deleteUserRows } from '../account/delete.ts'
import { fakeProvider, reply } from '../ai/fake.ts'
import { createAi } from '../ai/generate.ts'
import { usageStore } from '../ai/usage.ts'
import { createDatabase, createPool } from '../db/client.ts'
import {
  bodyMeasurements,
  bodyMetrics,
  lighterWeeks,
  mealItems,
  meals,
  profiles,
  syncState,
  weeklySummaries,
  workoutExercises,
  workouts,
  workoutSets,
} from '../db/schema.ts'
import { parseDatabaseUrl } from '../env.ts'
import { createLogger } from '../log.ts'
import { saveSubscription } from '../notifications/subscriptions.ts'
import type { SendNotification } from '../notifications/web-push.ts'
import { runWeeklyJob } from './weekly.ts'

const lines: string[] = []
const log = createLogger({ release: 'test', write: (line) => lines.push(line) })
const errors = () => lines.filter((line) => line.includes('"level":"error"'))
const pool = createPool(parseDatabaseUrl(process.env), log)
const db = createDatabase(pool)

// 08:00 in Kuala Lumpur on Monday 30 November: the report covers 23 to 29 November.
const NOW = new Date('2026-11-30T00:00:00.000Z')
const WEEK = { from: '2026-11-23', to: '2026-11-29' }
const id = () => uuidv7(NOW.getTime(), randomBytes(10))

const found = BUILT_IN_EXERCISES.find(({ nameEn }) => nameEn === 'Barbell bench press')
if (found === undefined) throw new Error('no bench press')
const bench = found

// The run covers every user of the shared test database, so each test reads
// the notifications sent to its own user's device.
const sent: (NotificationMessage & { endpoint: string })[] = []
const send: SendNotification = (target, message) => {
  sent.push({ ...message, endpoint: target.endpoint })
  return Promise.resolve('sent')
}
const sentTo = (endpoint: string) => sent.filter((message) => message.endpoint === endpoint)

beforeEach(() => {
  sent.length = 0
})

afterAll(async () => {
  await pool.end()
})

// What the model returns: references only, which code fills in.
const report = {
  zh: {
    summary:
      '完成 {workouts}，前一周是 {workouts_prev}；{logged_days} 里有 {on_target_days} 达标。',
    next: '训练日把蛋白吃到 {protein_target}。',
  },
  en: {
    summary: 'You trained {workouts}, after {workouts_prev}.',
    next: 'Eat {protein_target} of protein on training days.',
  },
}

function job(replies: string[], members: readonly string[], stopReason?: 'max_tokens') {
  const provider = fakeProvider(replies.map((text) => reply(text, stopReason)))
  const generate = createAi({ provider, usage: usageStore(db), now: () => NOW })
  return {
    provider,
    run: () =>
      runWeeklyJob({
        db,
        generate,
        aiMembers: () => Promise.resolve(new Set(members)),
        send,
        log,
        now: NOW,
      }),
  }
}

function row(userId: string, at = '2026-11-01T01:00:00.000Z') {
  return { id: id(), userId, createdAt: at, updatedAt: at, deletedAt: null, serverVersion: 1 }
}

/**
 * A user who trained once the week before and three times in the reported
 * week, logged food on five of its days (two on target: 130 g protein and
 * 2,800 kcal; the others short of protein or energy), and weighed in on
 * both weeks.
 */
async function seed() {
  const userId = `user-${id()}`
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
      locale: 'zh',
    },
    NOW,
  )
  await db.insert(profiles).values({
    ...row(userId),
    proteinMode: 'fixed',
    proteinValue: 130,
    kcalTarget: 2800,
    phase: 'bulk',
    timeZone: 'Asia/Kuala_Lumpur',
  })
  for (const localDate of ['2026-11-18', '2026-11-23', '2026-11-25', '2026-11-27']) {
    const workout = {
      ...row(userId),
      startedAt: `${localDate}T02:00:00.000Z`,
      endedAt: `${localDate}T03:00:00.000Z`,
      localDate,
    }
    const slot = { ...row(userId), workoutId: workout.id, exerciseId: bench.id, position: 0 }
    await db.insert(workouts).values(workout)
    await db.insert(workoutExercises).values({ ...slot, repsMin: 6, repsMax: 10 })
    await db.insert(workoutSets).values(
      [0, 1, 2].map((position) => ({
        ...row(userId),
        workoutExerciseId: slot.id,
        workoutId: workout.id,
        exerciseId: bench.id,
        position,
        kind: 'working',
        weightKg: 60,
        reps: 8,
        completedAt: `${localDate}T02:30:00.000Z`,
      })),
    )
  }
  // Day of the week, then protein and energy of each of its two meals.
  const food: [string, number, number][] = [
    ['2026-11-23', 65, 1400],
    ['2026-11-24', 40, 1400],
    ['2026-11-25', 65, 1400],
    ['2026-11-26', 65, 1200],
    ['2026-11-27', 50, 1400],
  ]
  for (const [localDate, proteinG, kcal] of food) {
    for (const mealType of ['lunch', 'dinner']) {
      const eaten = { ...row(userId), eatenAt: `${localDate}T04:00:00.000Z`, localDate }
      await db.insert(meals).values({ ...eaten, mealType })
      await db.insert(mealItems).values({
        ...row(userId),
        mealId: eaten.id,
        position: 0,
        name: 'Chicken rice',
        grams: 300,
        proteinG,
        kcal,
        source: 'manual',
      })
    }
  }
  for (const [localDate, weightKg] of [
    ['2026-11-19', 60],
    ['2026-11-24', 60.2],
    ['2026-11-28', 60.4],
  ] as const) {
    await db.insert(bodyMetrics).values({
      ...row(userId),
      measuredAt: `${localDate}T00:00:00.000Z`,
      localDate,
      weightKg,
      source: 'manual',
    })
  }
  return { userId, endpoint }
}

const stored = (userId: string) =>
  db.select().from(weeklySummaries).where(eq(weeklySummaries.userId, userId))

// The ROADMAP's check, straight from the tables: finished workouts of the
// week, and days whose meals reach both targets (within 5 % of the energy).
async function fromDatabase(userId: string) {
  const [sessions] = await db
    .select({ count: count() })
    .from(workouts)
    .where(
      and(
        eq(workouts.userId, userId),
        isNotNull(workouts.endedAt),
        between(workouts.localDate, WEEK.from, WEEK.to),
      ),
    )
  const days = await db
    .select({
      proteinG: sql<string>`sum(${mealItems.proteinG})`,
      kcal: sql<string>`sum(${mealItems.kcal})`,
    })
    .from(meals)
    .innerJoin(mealItems, eq(mealItems.mealId, meals.id))
    .where(and(eq(meals.userId, userId), between(meals.localDate, WEEK.from, WEEK.to)))
    .groupBy(meals.localDate)
  const onTarget = days.filter(
    ({ proteinG, kcal }) => Number(proteinG) >= 130 && Number(kcal) >= 2800 * 0.95,
  )
  return { sessions: sessions?.count ?? 0, onTargetDays: onTarget.length }
}

describe('weekly job (real Postgres)', () => {
  it('stores last week’s figures and report, matching the tables, and pushes once', async () => {
    const { userId, endpoint } = await seed()
    const { provider, run } = job([JSON.stringify(report)], [userId])
    // The run covers every user of the shared test database; only this one is in `ai`.
    await run()
    expect(provider.requests).toHaveLength(1)

    const [saved] = await stored(userId)
    if (saved === undefined) throw new Error('no report stored')
    expect(saved).toMatchObject({
      weekStart: WEEK.from,
      model: 'claude-haiku-5-5',
      promptVersion: 3,
    })
    const snapshot = weeklySnapshotSchema.parse(saved.snapshot)
    const { sessions, onTargetDays } = await fromDatabase(userId)
    expect(snapshot.facts.workouts?.value).toBe(sessions)
    expect(snapshot.facts.on_target_days?.value).toBe(onTargetDays)
    expect([sessions, onTargetDays]).toEqual([3, 2])
    expect(snapshot.facts.weight_change).toEqual({ value: 0.3, unit: 'kgDelta' })

    const text = weeklyReportSchema.parse(saved.report)
    expect(fillFacts(text.zh.summary, snapshot.facts, 'zh')).toBe(
      '完成 3 次训练，前一周是 1 次训练；5 天 里有 2 天 达标。',
    )

    // Written under the sync state with the user's latest version.
    const [state] = await db.select().from(syncState).where(eq(syncState.userId, userId))
    expect(saved.serverVersion).toBe(state?.serverVersion)
    const mine = sent.filter(({ notification }) => notification.title === '上周总结')
    expect(
      mine.map(({ notification }) => [notification.body, notification.navigate]),
    ).toContainEqual(['练了 3 次 · 9 组 · 饮食达标 2/5 天', 'https://app.test/'])

    // A second run repeats nothing.
    const again = job([], [userId])
    await again.run()
    expect(again.provider.requests).toHaveLength(0)
    expect(await stored(userId)).toHaveLength(1)
    expect(sentTo(endpoint)).toHaveLength(1)

    await deleteUserRows(db, userId, NOW)
    expect(await stored(userId)).toEqual([])
  })

  it('gives a user outside the ai group the figures without a model call', async () => {
    const { userId } = await seed()
    const { provider, run } = job([], [])
    await run()
    expect(provider.requests).toHaveLength(0)
    expect((await stored(userId)).map(({ report: text, model }) => [text, model])).toEqual([
      [null, null],
    ])
  })

  it('stores a lighter week’s figures without a model call or an error', async () => {
    const { userId, endpoint } = await seed()
    // From Tuesday: two of the week's three workouts.
    await db
      .insert(lighterWeeks)
      .values({ ...row(userId), startsOn: '2026-11-24', endsOn: '2026-11-30' })
    const { provider, run } = job([], [userId])
    await run()
    expect(provider.requests).toHaveLength(0)
    const [saved] = await stored(userId)
    expect(saved?.report).toBeNull()
    expect(weeklySnapshotSchema.parse(saved?.snapshot).facts.workouts?.value).toBe(3)
    expect(sentTo(endpoint)).toHaveLength(1)
    expect(errors().filter((line) => line.includes(userId))).toEqual([])
  })

  it('reads the user’s own tape and lighter weeks', async () => {
    const { userId } = await seed()
    const other = await seed()
    // The week before, 16 to 22 November, was a lighter one.
    await db
      .insert(lighterWeeks)
      .values({ ...row(userId), startsOn: '2026-11-16', endsOn: '2026-11-22' })
    for (const [localDate, weightKg] of [
      ['2026-09-28', 57.9],
      ['2026-09-30', 57.9],
    ] as const) {
      const measuredAt = `${localDate}T00:00:00.000Z`
      await db
        .insert(bodyMetrics)
        .values({ ...row(userId), measuredAt, localDate, weightKg, source: 'manual' })
    }
    for (const [localDate, site, valueCm] of [
      ['2026-09-29', 'waist', 75],
      ['2026-09-29', 'leftArm', 30],
      ['2026-11-26', 'waist', 75.5],
      ['2026-11-26', 'leftArm', 31],
    ] as const) {
      const measuredAt = `${localDate}T00:00:00.000Z`
      await db
        .insert(bodyMeasurements)
        .values({ ...row(userId), measuredAt, localDate, site, valueCm })
    }
    await job([], []).run()
    const snapshotOf = async (user: string) =>
      weeklySnapshotSchema.parse((await stored(user))[0]?.snapshot)
    const mine = await snapshotOf(userId)
    expect(mine).toMatchObject({ gain: 'muscle', afterLighterWeek: 'ended' })
    expect(mine.facts.gain_arm).toEqual({ value: 1, unit: 'cmDelta' })
    expect(mine.facts).not.toHaveProperty('workouts_prev')
    const theirs = await snapshotOf(other.userId)
    expect(theirs).not.toHaveProperty('gain')
    expect(theirs.facts.workouts_prev?.value).toBe(1)
  })

  it('logs an error for a report that was cut off, and keeps its figures', async () => {
    const { userId } = await seed()
    await job(['{"zh":{"summary":"你'], [userId], 'max_tokens').run()
    expect((await stored(userId)).map(({ report: text }) => text)).toEqual([null])
    const mine = errors().filter((line) => line.includes(userId))
    expect(mine).toHaveLength(1)
    expect(mine[0]).toContain('weekly report without text')
  })
})
