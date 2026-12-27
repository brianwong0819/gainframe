import { randomBytes } from 'node:crypto'

import {
  BUILT_IN_EXERCISES,
  fillFacts,
  type NotificationMessage,
  plateauAnalysisSchema,
  plateauSnapshotSchema,
  uuidv7,
} from '@gainframe/shared'
import { eq } from 'drizzle-orm'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { deleteUserRows } from '../account/delete.ts'
import { fakeProvider, type FakeStep, reply } from '../ai/fake.ts'
import { createAi } from '../ai/generate.ts'
import { usageStore } from '../ai/usage.ts'
import { createDatabase, createPool } from '../db/client.ts'
import {
  aiUsage,
  bodyMetrics,
  lighterWeeks,
  mealItems,
  meals,
  plateauAnalyses,
  profiles,
  syncState,
  workoutExercises,
  workouts,
  workoutSets,
} from '../db/schema.ts'
import { parseDatabaseUrl } from '../env.ts'
import { createLogger } from '../log.ts'
import { pullRows } from '../sync/pull.ts'
import { saveSubscription } from '../notifications/subscriptions.ts'
import type { SendNotification } from '../notifications/web-push.ts'
import { runPlateauJob } from './plateau.ts'

const lines: string[] = []
const log = createLogger({ release: 'test', write: (line) => lines.push(line) })
const errors = () => lines.filter((line) => line.includes('"level":"error"'))
const pool = createPool(parseDatabaseUrl(process.env), log)
const db = createDatabase(pool)

// 20:00 in Kuala Lumpur on Wednesday 2 December.
const NOW = new Date('2026-12-02T12:00:00.000Z')
const id = () => uuidv7(NOW.getTime(), randomBytes(10))

const found = BUILT_IN_EXERCISES.find(({ nameEn }) => nameEn === 'Barbell bench press')
if (found === undefined) throw new Error('no bench press')
const bench = found

const sent: NotificationMessage[] = []
const send: SendNotification = (_, message) => {
  sent.push(message)
  return Promise.resolve('sent')
}

beforeEach(() => {
  sent.length = 0
  lines.length = 0
})

afterAll(async () => {
  await pool.end()
})

// What the model returns: references only, which code fills in.
const analysis = {
  zh: {
    why: '停了 {weeks_flat}，胸每周只有 {sets_week_chest}，不到 {zone_target_min}。',
    next: '胸每周加 {add_sets}，蛋白质 {logged_days} 里只有 {protein_days_met} 达标。',
  },
  en: {
    why: 'Flat for {weeks_flat} on {sets_week_chest} of chest a week.',
    next: 'Add {add_sets} a week.',
  },
}

function job(replies: string[], failures: FakeStep[] = []) {
  const provider = fakeProvider([...failures, ...replies.map((text) => reply(text))])
  const generate = createAi({ provider, usage: usageStore(db), now: () => NOW })
  return {
    provider,
    run: (userId: string) =>
      runPlateauJob({ db, generate, send, log, now: NOW }, { job: 'plateau', userId }),
  }
}

function row(userId: string, at = '2026-11-01T01:00:00.000Z') {
  return { id: id(), userId, createdAt: at, updatedAt: at, deletedAt: null, serverVersion: 1 }
}

/**
 * A user whose bench press peaked on 4 November (80 × 8) and stayed below it
 * in four workouts since, two sets each; a weigh-in every other day; and
 * three meals a day for the first 20 days of the plateau.
 */
async function seed() {
  const userId = `user-${id()}`
  await saveSubscription(
    db,
    userId,
    {
      endpoint: `https://web.push.apple.com/${randomBytes(16).toString('base64url')}`,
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
      localDate,
    }
    const slot = { ...row(userId), workoutId: workout.id, exerciseId: bench.id, position: 0 }
    await db.insert(workouts).values(workout)
    await db.insert(workoutExercises).values({ ...slot, repsMin: 6, repsMax: 10 })
    await db.insert(workoutSets).values(
      reps.map((count, position) => ({
        ...row(userId),
        workoutExerciseId: slot.id,
        workoutId: workout.id,
        exerciseId: bench.id,
        position,
        kind: 'working',
        weightKg: localDate === '2026-10-28' ? 77.5 : 80,
        reps: count,
        completedAt: `${localDate}T02:30:00.000Z`,
      })),
    )
  }
  for (let day = 0; day < 14; day++) {
    const localDate = new Date(Date.UTC(2026, 10, 5 + day * 2)).toISOString().slice(0, 10)
    await db.insert(bodyMetrics).values({
      ...row(userId),
      measuredAt: `${localDate}T00:00:00.000Z`,
      localDate,
      weightKg: 60 + day * 0.02,
      source: 'manual',
    })
  }
  for (let day = 0; day < 20; day++) {
    const localDate = new Date(Date.UTC(2026, 10, 5 + day)).toISOString().slice(0, 10)
    for (const mealType of ['breakfast', 'lunch', 'dinner']) {
      const eaten = { ...row(userId), eatenAt: `${localDate}T04:00:00.000Z`, localDate }
      await db.insert(meals).values({ ...eaten, mealType })
      await db.insert(mealItems).values({
        ...row(userId),
        mealId: eaten.id,
        position: 0,
        name: 'Chicken rice',
        grams: 300,
        proteinG: day % 2 === 0 ? 50 : 30,
        kcal: 900,
        source: 'manual',
      })
    }
  }
  return userId
}

const stored = (userId: string) =>
  db.select().from(plateauAnalyses).where(eq(plateauAnalyses.userId, userId))

describe('plateau job (real Postgres)', () => {
  it('stores an analysis whose references resolve to real numbers, and pushes once', async () => {
    const userId = await seed()
    const { provider, run } = job([JSON.stringify(analysis)])
    expect(await run(userId)).toEqual({ plateaus: 1, analysed: 1, failed: 0 })

    const [saved] = await stored(userId)
    if (saved === undefined) throw new Error('no analysis stored')
    expect(saved).toMatchObject({
      exerciseId: bench.id,
      bestDate: '2026-11-04',
      localDate: '2026-12-02',
      model: 'claude-haiku-5-5',
      promptVersion: 1,
    })
    const snapshot = plateauSnapshotSchema.parse(saved.snapshot)
    const text = plateauAnalysisSchema.parse(saved.analysis)
    expect(fillFacts(text.zh.why, snapshot.facts, 'zh')).toBe(
      '停了 4 周，胸每周只有 2 组，不到 10 组。',
    )
    // 20 logged days, every other one at 150 g against the 130 g target.
    expect(fillFacts(text.zh.next, snapshot.facts, 'zh')).toBe(
      '胸每周加 2 组，蛋白质 20 天 里只有 10 天 达标。',
    )
    expect(snapshot.facts.kcal_vs_target).toEqual({ value: -100, unit: 'kcalDelta' })
    const request = provider.requests[0]?.messages[0]?.content[0]
    expect(request?.type === 'text' && request.text).toContain('Exercise: Barbell bench press')

    // Written under the sync state with a version of the user's, so a pull sees it. The
    // weekly job's test runs over every user of the shared database and may write this
    // user a summary meanwhile (L-066), so later versions and other tables are allowed.
    const [state] = await db.select().from(syncState).where(eq(syncState.userId, userId))
    expect(state?.serverVersion).toBeGreaterThanOrEqual(saved.serverVersion)
    const pulled = await pullRows(db, userId, saved.serverVersion - 1)
    expect(pulled.rows.map(({ table, row }) => [table, row.id])).toContainEqual([
      'plateauAnalyses',
      saved.id,
    ])
    expect(sent.map(({ notification }) => [notification.title, notification.navigate])).toEqual([
      ['杠铃卧推 4 周没涨', `https://app.test/progress/exercise#${bench.id}`],
    ])

    // The same plateau is not analysed again.
    const again = job([])
    expect(await again.run(userId)).toEqual({ plateaus: 1, analysed: 0, failed: 0 })
    expect(again.provider.requests).toHaveLength(0)
    expect(sent).toHaveLength(1)

    await deleteUserRows(db, userId, NOW)
    expect(await stored(userId)).toEqual([])
  })

  it('writes a new analysis when the lift is flat again after a lighter week', async () => {
    const userId = await seed()
    await job([JSON.stringify(analysis)]).run(userId)
    const [first] = await stored(userId)
    // Written before the week that ended on 10 November; flat again since.
    await db
      .update(plateauAnalyses)
      .set({ localDate: '2026-11-04' })
      .where(eq(plateauAnalyses.userId, userId))
    await db
      .insert(lighterWeeks)
      .values({ ...row(userId), startsOn: '2026-11-05', endsOn: '2026-11-10' })
    expect(await job([JSON.stringify(analysis)]).run(userId)).toMatchObject({ analysed: 1 })
    const rows = await stored(userId)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ id: first?.id, localDate: '2026-12-02', analysis })
    const facts = plateauSnapshotSchema.parse(rows[0]?.snapshot).facts
    expect(facts.weeks_flat).toEqual({ value: 3, unit: 'weeks' })

    expect(await job([]).run(userId)).toEqual({ plateaus: 1, analysed: 0, failed: 0 })
  })

  it('keeps a failed analysis without text, and drops one over the daily cap', async () => {
    const userId = await seed()
    const written = { ...analysis, en: { ...analysis.en, next: 'Add 2 sets.' } }
    const invalid = job([JSON.stringify(written), JSON.stringify(written)])
    expect(await invalid.run(userId)).toEqual({ plateaus: 1, analysed: 0, failed: 1 })
    expect((await stored(userId)).map(({ analysis: text }) => text)).toEqual([null])
    expect(sent).toEqual([])
    // The alarm reads error lines; a call over the cap below adds none.
    expect(errors().map((line) => line.includes(userId))).toEqual([true])

    const capped = await seed()
    await db
      .insert(aiUsage)
      .values({ userId: capped, day: '2026-12-02', feature: 'plateau', calls: 5 })
    const none = job([])
    expect(await none.run(capped)).toEqual({ plateaus: 1, analysed: 0, failed: 1 })
    expect(await stored(capped)).toEqual([])
    expect(errors()).toHaveLength(1)
  })

  it('drops an analysis the provider could not take, so a later workout tries again', async () => {
    const userId = await seed()
    const down = job([], [{ throws: new Error('503 overloaded') }])
    expect(await down.run(userId)).toEqual({ plateaus: 1, analysed: 0, failed: 1 })
    expect(await stored(userId)).toEqual([])

    const later = job([JSON.stringify(analysis)])
    expect(await later.run(userId)).toEqual({ plateaus: 1, analysed: 1, failed: 0 })
  })
})
