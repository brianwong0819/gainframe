import { randomUUID } from 'node:crypto'

import {
  BUILT_IN_EXERCISES,
  pullResponseSchema,
  pushResponseSchema,
  SYNC_VERSION,
  SYNC_VERSION_HEADER,
  syncConfig,
  type SyncedTableName,
  TOKEN_HEADER,
} from '@gainframe/shared'
import { eq, sql } from 'drizzle-orm'
import type { MiddlewareHandler } from 'hono'
import { afterAll, describe, expect, it } from 'vitest'

import { createApp } from '../app.ts'
import type { AppEnv } from '../context.ts'
import { createDatabase, createPool } from '../db/client.ts'
import { mealItems, meals, syncState, workoutSets } from '../db/schema.ts'
import { parseDatabaseUrl } from '../env.ts'
import type { PlateauJob } from '../jobs/plateau.ts'
import { createLogger } from '../log.ts'
import { pullRows } from '../sync/pull.ts'

const lines: string[] = []
const log = createLogger({ release: 'test', write: (line) => lines.push(line) })
const pool = createPool(parseDatabaseUrl(process.env), log)
const db = createDatabase(pool)
const NOW = new Date('2026-11-22T12:00:00.000Z')

// Stands in for auth.ts: the token is the user's `sub`, and a `sub` that
// starts with `ai-` is in the `ai` group.
const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  const userId = c.req.header(TOKEN_HEADER)?.replace('Bearer ', '') ?? ''
  c.set('userId', userId)
  c.set('username', userId)
  return next()
}
const plateauJobs: PlateauJob[] = []
const app = createApp({
  log,
  requireUser,
  db,
  deleteIdentity: () => Promise.resolve(),
  generate: () => Promise.reject(new Error('no AI route here')),
  coach: {
    reserve: () => Promise.reject(new Error('no coach route here')),
    answer: () => Promise.reject(new Error('no coach route here')),
  },
  isAiMember: (username) => Promise.resolve(username.startsWith('ai-')),
  notifier: null,
  startRestAlarm: () => Promise.resolve(),
  startPlateauJob: (job) => {
    plateauJobs.push(job)
    return Promise.resolve()
  },
  now: () => NOW,
})

afterAll(async () => {
  await pool.end()
})

// A random version 4 UUID with the version digit set to 7, which is all the schema checks.
const uuidv7 = () => randomUUID().replace(/^(.{14})4/, '$17')
// Each test signs in as a new user, so tests share the database without clearing it.
const newUser = () => `user-${randomUUID()}`
const at = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000).toISOString()

function headers(user: string) {
  return { [TOKEN_HEADER]: `Bearer ${user}`, [SYNC_VERSION_HEADER]: String(SYNC_VERSION) }
}

async function push(user: string, rows: { table: SyncedTableName; row: object }[]) {
  const res = await app.request('/api/sync/push', {
    method: 'POST',
    headers: { ...headers(user), 'content-type': 'application/json' },
    body: JSON.stringify({ rows }),
  })
  expect(res.status).toBe(200)
  return pushResponseSchema.parse(await res.json()).results.map((result) => result.status)
}

async function pull(user: string, cursor = 0) {
  const res = await app.request(`/api/sync/pull?cursor=${String(cursor)}`, {
    headers: headers(user),
  })
  expect(res.status).toBe(200)
  return pullResponseSchema.parse(await res.json())
}

function workoutSet(updatedAt: string, values: { id?: string; reps?: number } = {}) {
  return {
    table: 'workoutSets' as const,
    row: {
      id: values.id ?? uuidv7(),
      createdAt: at(-60),
      updatedAt,
      deletedAt: null,
      workoutExerciseId: uuidv7(),
      workoutId: uuidv7(),
      exerciseId: BUILT_IN_EXERCISES[0]?.id,
      position: 0,
      kind: 'working',
      weightKg: 60,
      reps: values.reps ?? 8,
      rpe: null,
      durationS: null,
      distanceM: null,
      level: null,
      energyKcal: null,
      avgHeartRateBpm: null,
      inclinePct: null,
      floors: null,
      completedAt: updatedAt,
    },
  }
}

function workout(endedAt: string | null) {
  return {
    table: 'workouts' as const,
    row: {
      id: uuidv7(),
      createdAt: at(-60),
      updatedAt: at(-1),
      deletedAt: null,
      startedAt: at(-60),
      endedAt,
      planDayId: null,
      localDate: '2026-11-22',
      note: null,
      restStartedAt: null,
      restEndsAt: null,
    },
  }
}

function customExercise(id: string) {
  return {
    table: 'exercises' as const,
    row: {
      id,
      createdAt: at(-60),
      updatedAt: at(-60),
      deletedAt: null,
      nameZh: null,
      nameEn: 'Landmine press',
      muscle: 'shoulders',
      secondaryMuscles: ['triceps'],
      equipment: 'barbell',
      defaultRestS: 90,
      cues: null,
      logType: 'weight_reps',
    },
  }
}

function meal(id: string) {
  return {
    table: 'meals' as const,
    row: {
      id,
      createdAt: at(-30),
      updatedAt: at(-30),
      deletedAt: null,
      eatenAt: at(-40),
      localDate: '2026-11-22',
      mealType: 'lunch',
      name: 'Chicken rice',
      photoKey: null,
    },
  }
}

function mealItem(mealId: string) {
  return {
    table: 'mealItems' as const,
    row: {
      id: uuidv7(),
      createdAt: at(-30),
      updatedAt: at(-30),
      deletedAt: null,
      mealId,
      position: 0,
      name: 'Steamed chicken',
      grams: 150.5,
      proteinG: 32.5,
      kcal: 280,
      source: 'ai',
      aiRaw: { name: 'Roast chicken', grams: 120, alternatives: ['Steamed chicken'] },
    },
  }
}

function profile() {
  return {
    table: 'profiles' as const,
    row: {
      id: uuidv7(),
      createdAt: at(-30),
      updatedAt: at(-30),
      deletedAt: null,
      proteinMode: 'fixed',
      proteinValue: 125,
      kcalTarget: 2750,
      sex: 'male',
      birthYear: 2001,
      heightCm: 175.5,
      activityLevel: 'moderate',
      phase: 'bulk',
      timeZone: 'Asia/Kuala_Lumpur',
      kcalTargetSetAt: '2026-11-20T08:00:00.000Z',
    },
  }
}

function bodyMetric() {
  return {
    table: 'bodyMetrics' as const,
    row: {
      id: uuidv7(),
      createdAt: at(-30),
      updatedAt: at(-30),
      deletedAt: null,
      measuredAt: at(-30),
      localDate: '2026-11-23',
      weightKg: 62.4,
      bodyFatPct: null,
      skeletalMuscleKg: null,
      fatMassKg: null,
      source: 'manual',
    },
  }
}

function savedFood() {
  return {
    table: 'foods' as const,
    row: {
      id: uuidv7(),
      createdAt: at(-30),
      updatedAt: at(-30),
      deletedAt: null,
      tableId: 'usda-173180',
      name: 'Whey',
      proteinPer100G: 68.6,
      kcalPer100G: 371,
      servings: [{ label: '1 scoop', grams: 35 }],
    },
  }
}

describe('sync (real Postgres)', () => {
  it('asks an app without a supported sync version to update', async () => {
    const res = await app.request('/api/sync/pull', {
      headers: { [TOKEN_HEADER]: `Bearer ${newUser()}` },
    })
    expect(res.status).toBe(426)
  })

  it.each(['1', '2', '3', '4', '5', '10', '11', '14', '18', '19', '20', '21', '22', '24'])(
    'asks a version %s app, which cannot read the newer tables, to update',
    async (version) => {
      const res = await app.request('/api/sync/pull', {
        headers: { ...headers(newUser()), [SYNC_VERSION_HEADER]: version },
      })
      expect(res.status).toBe(426)
    },
  )

  it("round-trips a meal and its items, the model's estimate included, to its owner only", async () => {
    const userA = newUser()
    const lunch = meal(uuidv7())
    const item = mealItem(lunch.row.id)
    expect(await push(userA, [lunch, item])).toEqual(['applied', 'applied'])

    expect((await pull(userA)).rows).toEqual([
      { table: 'meals', row: { ...lunch.row, userId: userA } },
      { table: 'mealItems', row: { ...item.row, userId: userA } },
    ])
    expect((await pull(newUser())).rows).toEqual([])
  })

  it('round-trips the profile body fields and a weigh-in to their owner only', async () => {
    const userA = newUser()
    const goals = profile()
    const weighIn = bodyMetric()
    expect(await push(userA, [goals, weighIn])).toEqual(['applied', 'applied'])

    expect((await pull(userA)).rows).toEqual([
      { table: 'profiles', row: { ...goals.row, userId: userA } },
      { table: 'bodyMetrics', row: { ...weighIn.row, userId: userA } },
    ])
    expect((await pull(newUser())).rows).toEqual([])
  })

  it('round-trips an edited food table entry, servings included, to its owner only', async () => {
    const userA = newUser()
    const whey = savedFood()
    expect(await push(userA, [whey])).toEqual(['applied'])

    expect((await pull(userA)).rows).toEqual([
      { table: 'foods', row: { ...whey.row, userId: userA } },
    ])
    expect((await pull(newUser())).rows).toEqual([])
  })

  it('pulls pushed rows back as they were sent, once', async () => {
    const user = newUser()
    const set = workoutSet(at(-10))
    expect(await push(user, [set])).toEqual(['applied'])

    const first = await pull(user)
    expect(first.rows).toEqual([{ table: 'workoutSets', row: { ...set.row, userId: user } }])
    expect(first.more).toBe(false)
    expect((await pull(user, first.cursor)).rows).toEqual([])
  })

  it('ignores a replayed batch, so a retry after a lost response changes nothing', async () => {
    const user = newUser()
    const batch = [workoutSet(at(-10)), workoutSet(at(-9))]
    expect(await push(user, batch)).toEqual(['applied', 'applied'])
    const { cursor } = await pull(user)

    expect(await push(user, batch)).toEqual(['ignored', 'ignored'])
    expect((await pull(user, cursor)).rows).toEqual([])
  })

  it('keeps the later edit whole when two devices edit the same set before either syncs', async () => {
    // The phone changes reps to 10 at -5 min; the laptop, offline, had changed
    // them to 6 at -8 min and syncs afterwards. Last writer wins by `updatedAt`,
    // not by arrival: the laptop's older edit is ignored and is lost.
    const user = newUser()
    const id = uuidv7()
    expect(await push(user, [workoutSet(at(-20), { id })])).toEqual(['applied'])
    expect(await push(user, [workoutSet(at(-5), { id, reps: 10 })])).toEqual(['applied'])
    expect(await push(user, [workoutSet(at(-8), { id, reps: 6 })])).toEqual(['ignored'])

    const { rows } = await pull(user)
    expect(rows.map(({ row }) => row.reps)).toEqual([10])
  })

  it('syncs a delete as a tombstone', async () => {
    const user = newUser()
    const set = workoutSet(at(-10))
    await push(user, [set])
    const { cursor } = await pull(user)

    const deleted = { ...set, row: { ...set.row, updatedAt: at(-1), deletedAt: at(-1) } }
    expect(await push(user, [deleted])).toEqual(['applied'])
    const { rows } = await pull(user, cursor)
    expect(rows.map(({ row }) => row.deletedAt)).toEqual([at(-1)])
  })

  it("never shows or changes another user's rows", async () => {
    const userA = newUser()
    const userB = newUser()
    const set = workoutSet(at(-10))
    await push(userA, [set])

    expect((await pull(userB)).rows).toEqual([])
    const takeover = workoutSet(at(-1), { id: set.row.id, reps: 1 })
    const res = await app.request('/api/sync/push', {
      method: 'POST',
      headers: { ...headers(userB), 'content-type': 'application/json' },
      body: JSON.stringify({ rows: [takeover] }),
    })
    expect(pushResponseSchema.parse(await res.json()).results).toEqual([
      { status: 'rejected', reason: 'not_owned', issues: ['id'] },
    ])
    expect((await pull(userA)).rows.map(({ row }) => row.reps)).toEqual([8])
  })

  it('rejects bad rows one by one and stores the rest', async () => {
    const user = newUser()
    const invalid = workoutSet(at(-10), { reps: -1 })
    const ahead = workoutSet(at(10))
    const unknownExercise = workoutSet(at(-10))
    unknownExercise.row.exerciseId = uuidv7()
    const res = await app.request('/api/sync/push', {
      method: 'POST',
      headers: { ...headers(user), 'content-type': 'application/json' },
      body: JSON.stringify({ rows: [invalid, ahead, unknownExercise, workoutSet(at(-10))] }),
    })

    expect(pushResponseSchema.parse(await res.json()).results).toEqual([
      { status: 'rejected', reason: 'invalid', issues: ['reps'] },
      { status: 'rejected', reason: 'clock_skew', issues: ['updatedAt'] },
      { status: 'rejected', reason: 'unknown_exercise', issues: ['exerciseId'] },
      { status: 'applied' },
    ])
    // One line with counts and issue paths, never row values.
    const line = lines.findLast((entry) => entry.includes('"sync push"'))
    expect(JSON.parse(line ?? '{}')).toMatchObject({
      received: 4,
      applied: 1,
      ignored: 0,
      rejected: 3,
      rejectedIssues:
        'workoutSets.reps invalid, workoutSets.updatedAt clock_skew, workoutSets.exerciseId unknown_exercise',
    })
    expect(line).not.toContain(user)
  })

  it('moves a set to another exercise when a later push names it', async () => {
    const user = newUser()
    const set = workoutSet(at(-10))
    await push(user, [set])
    const { cursor } = await pull(user)
    const exerciseId = BUILT_IN_EXERCISES[1]?.id
    const moved = { ...set, row: { ...set.row, exerciseId, updatedAt: at(-5) } }
    expect(await push(user, [moved])).toEqual(['applied'])
    expect((await pull(user, cursor)).rows.map(({ row }) => [row.id, row.exerciseId])).toEqual([
      [set.row.id, exerciseId],
    ])
  })

  it('brings a merged exercise to a second device', async () => {
    const user = newUser()
    const exercise = customExercise(uuidv7())
    const sets = [workoutSet(at(-10)), workoutSet(at(-10))]
    for (const { row } of sets) row.exerciseId = exercise.row.id
    await push(user, [exercise, ...sets])
    const { cursor } = await pull(user)

    // As the device queues a merge: the rows, then the exercise it empties.
    const updatedAt = at(-5)
    const into = BUILT_IN_EXERCISES[0]?.id
    const merged = [
      ...sets.map((set) => ({ ...set, row: { ...set.row, exerciseId: into, updatedAt } })),
      { ...exercise, row: { ...exercise.row, deletedAt: updatedAt, updatedAt } },
    ]
    expect(await push(user, merged)).toEqual(['applied', 'applied', 'applied'])

    // A device that had the rows gets the changes, and a new one the same state.
    for (const from of [cursor, 0]) {
      const { rows } = await pull(user, from)
      const pulled = rows.filter(({ table }) => table === 'workoutSets')
      expect(pulled.map(({ row }) => row.exerciseId)).toEqual([into, into])
      expect(rows.find(({ table }) => table === 'exercises')?.row.deletedAt).toBe(updatedAt)
    }
    // A device that was offline can still log a set under it.
    const late = workoutSet(at(-1))
    late.row.exerciseId = exercise.row.id
    expect(await push(user, [late])).toEqual(['applied'])
  })

  it("accepts a set of the user's own exercise, sent in the same batch or earlier", async () => {
    const user = newUser()
    const exerciseId = uuidv7()
    const sameBatch = workoutSet(at(-10))
    sameBatch.row.exerciseId = exerciseId
    // The set comes first in the batch; exercises are applied first anyway.
    expect(await push(user, [sameBatch, customExercise(exerciseId)])).toEqual([
      'applied',
      'applied',
    ])

    const later = workoutSet(at(-5))
    later.row.exerciseId = exerciseId
    expect(await push(user, [later])).toEqual(['applied'])
    expect(await push(newUser(), [later])).toEqual(['rejected'])
  })

  it('round-trips a dismissed card with and without an exercise', async () => {
    const user = newUser()
    const dismissal = (card: string, exerciseId: string | null) => ({
      table: 'dismissals' as const,
      row: {
        id: uuidv7(),
        createdAt: at(-10),
        updatedAt: at(-10),
        deletedAt: null,
        card,
        exerciseId,
        localDate: '2026-11-08',
      },
    })
    const lowMuscle = dismissal('lowMuscle', null)
    const plateau = dismissal('plateau', BUILT_IN_EXERCISES[0]?.id ?? null)
    expect(await push(user, [lowMuscle, plateau])).toEqual(['applied', 'applied'])
    expect((await pull(user)).rows).toEqual([
      { table: 'dismissals', row: { ...lowMuscle.row, userId: user } },
      { table: 'dismissals', row: { ...plateau.row, userId: user } },
    ])
  })

  it('brings a goal weight, its change and its removal to a second device, never to another user', async () => {
    const user = newUser()
    const set = {
      table: 'weightGoals' as const,
      row: {
        id: uuidv7(),
        createdAt: at(-30),
        updatedAt: at(-30),
        deletedAt: null as string | null,
        goalKg: 70,
        startKg: 64.1,
      },
    }
    expect(await push(user, [set])).toEqual(['applied'])
    const first = await pull(user)
    expect(first.rows).toEqual([{ table: 'weightGoals', row: { ...set.row, userId: user } }])

    const changed = { ...set, row: { ...set.row, goalKg: 72.5, updatedAt: at(-20) } }
    const removed = { ...set, row: { ...changed.row, deletedAt: at(-10), updatedAt: at(-10) } }
    expect(await push(user, [changed])).toEqual(['applied'])
    const second = await pull(user, first.cursor)
    expect(second.rows).toEqual([{ table: 'weightGoals', row: { ...changed.row, userId: user } }])
    expect(await push(user, [removed])).toEqual(['applied'])
    expect((await pull(user, second.cursor)).rows).toEqual([
      { table: 'weightGoals', row: { ...removed.row, userId: user } },
    ])
    expect((await pull(newUser())).rows).toEqual([])
  })

  it('pages a pull across tables in the order the rows were applied', async () => {
    const user = newUser()
    const exerciseId = uuidv7()
    await push(user, [workoutSet(at(-10)), customExercise(exerciseId), workoutSet(at(-9))])

    const first = await pullRows(db, user, 0, 2)
    expect(first.rows.map(({ table }) => table)).toEqual(['exercises', 'workoutSets'])
    expect(first.more).toBe(true)
    const second = await pullRows(db, user, first.cursor, 2)
    expect(second.rows.map(({ table }) => table)).toEqual(['workoutSets'])
    expect(second.more).toBe(false)
  })

  // ROADMAP M2-15.
  describe('the size of an account', () => {
    const counted = async (user: string) => {
      const [state] = await db.select().from(syncState).where(eq(syncState.userId, user))
      return state?.storedBytes
    }
    const held = async (user: string) => {
      let bytes = 0
      for (const table of [workoutSets, meals, mealItems]) {
        const [row] = await db
          .select({ bytes: sql<string>`coalesce(sum(pg_column_size(${table}.*)), 0)` })
          .from(table)
          .where(eq(table.userId, user))
        bytes += Number(row?.bytes)
      }
      return bytes
    }

    it('is what its rows take, through edits, deletes, replays and a row sent twice', async () => {
      const user = newUser()
      const lunch = meal(uuidv7())
      const item = mealItem(lunch.row.id)
      const set = workoutSet(at(-20))
      await push(user, [lunch, item, set])
      const first = await counted(user)
      expect(first).toBeGreaterThan(0)
      expect(first).toBe(await held(user))

      await push(user, [lunch, item, set])
      expect(await counted(user)).toBe(first)

      // Long enough for Postgres to compress it or move it out of the row.
      const aiRaw = { name: 'x'.repeat(3900) }
      const edited = { ...item, row: { ...item.row, aiRaw, updatedAt: at(-19) } }
      await push(user, [edited])
      expect(await counted(user)).toBe(await held(user))
      await push(user, [{ ...edited, row: { ...edited.row, grams: 90, updatedAt: at(-18) } }])
      expect(await counted(user)).toBe(await held(user))

      const deleted = { ...edited.row, aiRaw: null, updatedAt: at(-17), deletedAt: at(-17) }
      const twice = workoutSet(at(-16))
      await push(user, [
        { ...item, row: deleted },
        twice,
        { ...twice, row: { ...twice.row, rpe: 8, updatedAt: at(-15) } },
      ])
      expect(await counted(user)).toBe(await held(user))
    })

    it('at the limit refuses changes, still answers replays and pulls, and leaves others alone', async () => {
      const user = newUser()
      const set = workoutSet(at(-20))
      await push(user, [set])
      await db
        .update(syncState)
        .set({ storedBytes: syncConfig.accountMbMax * 1_000_000 })
        .where(eq(syncState.userId, user))

      const res = await app.request('/api/sync/push', {
        method: 'POST',
        headers: { ...headers(user), 'content-type': 'application/json' },
        body: JSON.stringify({
          rows: [set, workoutSet(at(-10)), workoutSet(at(-5), { id: set.row.id, reps: 9 })],
        }),
      })
      const refused = { status: 'rejected', reason: 'account_full', issues: ['id'] }
      expect(pushResponseSchema.parse(await res.json()).results).toEqual([
        { status: 'ignored' },
        refused,
        refused,
      ])
      expect((await pull(user)).rows).toHaveLength(1)
      expect(await push(newUser(), [workoutSet(at(-10))])).toEqual(['applied'])
    })

    // ROADMAP M2-16.
    it('goes by the limit the owner set for one account', async () => {
      const user = newUser()
      const limit = (values: { limitMb: number | null; storedBytes?: number }) =>
        db.update(syncState).set(values).where(eq(syncState.userId, user))
      await push(user, [workoutSet(at(-20))])

      await limit({ limitMb: 0 })
      expect(await push(user, [workoutSet(at(-19))])).toEqual(['rejected'])

      const aboveDefault = syncConfig.accountMbMax * 1_000_000
      await limit({ limitMb: syncConfig.accountMbMax + 1, storedBytes: aboveDefault })
      expect(await push(user, [workoutSet(at(-18))])).toEqual(['applied'])

      await limit({ limitMb: null })
      expect(await push(user, [workoutSet(at(-17))])).toEqual(['rejected'])
    })

    // ROADMAP M2-17.
    it('refuses changes while its backup is paused, and takes them again afterwards', async () => {
      const user = newUser()
      const set = workoutSet(at(-20))
      const later = workoutSet(at(-10))
      await push(user, [set])
      const pause = (backupPausedAt: string | null) =>
        db.update(syncState).set({ backupPausedAt }).where(eq(syncState.userId, user))

      await pause(at(0))
      const res = await app.request('/api/sync/push', {
        method: 'POST',
        headers: { ...headers(user), 'content-type': 'application/json' },
        body: JSON.stringify({ rows: [set, later] }),
      })
      expect(pushResponseSchema.parse(await res.json()).results).toEqual([
        { status: 'ignored' },
        { status: 'rejected', reason: 'account_paused', issues: ['id'] },
      ])
      expect((await pull(user)).rows).toHaveLength(1)

      await pause(null)
      expect(await push(user, [later])).toEqual(['applied'])
    })
  })

  // ROADMAP M2-17: the admin page's "last used".
  it('records the last pull of an account that has backed up, and no other', async () => {
    const lastSeen = async (id: string) => {
      const [state] = await db.select().from(syncState).where(eq(syncState.userId, id))
      return state?.lastSeenAt
    }
    const user = newUser()
    await pull(user)
    expect(await lastSeen(user)).toBeUndefined()

    await push(user, [workoutSet(at(-10))])
    for (const [stored, afterPull] of [
      [null, at(0)],
      [at(-59), at(-59)],
      [at(-61), at(0)],
    ] as const) {
      await db.update(syncState).set({ lastSeenAt: stored }).where(eq(syncState.userId, user))
      await pull(user)
      expect(await lastSeen(user)).toBe(afterPull)
    }
  })

  it('answers 400 to a body that is not a push request', async () => {
    const res = await app.request('/api/sync/push', {
      method: 'POST',
      headers: { ...headers(newUser()), 'content-type': 'application/json' },
      body: '{"rows": []}',
    })
    expect(res.status).toBe(400)
  })

  it('starts the plateau job for a finished workout of an ai group member only', async () => {
    const member = `ai-${randomUUID()}`
    plateauJobs.length = 0
    await push(member, [workout(null), workoutSet(at(-2))])
    await push(newUser(), [workout(at(-1))])
    expect(plateauJobs).toEqual([])
    const finished = workout(at(-1))
    await push(member, [finished])
    expect(plateauJobs).toEqual([{ job: 'plateau', userId: member }])
    // A replay applies nothing, so it starts nothing.
    await push(member, [finished])
    expect(plateauJobs).toHaveLength(1)
  })
})
