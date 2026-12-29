import { randomBytes, randomUUID } from 'node:crypto'

import { type NotificationMessage, TOKEN_HEADER } from '@gainframe/shared'
import { eq } from 'drizzle-orm'
import type { MiddlewareHandler } from 'hono'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { createApp } from '../app.ts'
import type { AppEnv } from '../context.ts'
import { createDatabase, createPool } from '../db/client.ts'
import { restAlarms } from '../db/schema.ts'
import { parseDatabaseUrl } from '../env.ts'
import { createLogger } from '../log.ts'
import { type RestAlarmJob, runRestAlarm } from './rest-alarm.ts'
import type { PushTarget, SendNotification } from './web-push.ts'

const log = createLogger({ release: 'test', write: () => undefined })
const pool = createPool(parseDatabaseUrl(process.env), log)
const db = createDatabase(pool)
const NOW = new Date('2026-12-03T12:00:00.000Z')
const at = (seconds: number) => new Date(NOW.getTime() + seconds * 1000).toISOString()

const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  c.set('userId', c.req.header(TOKEN_HEADER)?.replace('Bearer ', '') ?? '')
  return next()
}

const sent: { target: PushTarget; message: NotificationMessage }[] = []
const send: SendNotification = (target, message) => {
  sent.push({ target, message })
  return Promise.resolve('sent')
}

const started: RestAlarmJob[] = []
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
  isAiMember: () => Promise.resolve(false),
  notifier: { publicKey: Buffer.alloc(65, 4).toString('base64url'), send },
  startRestAlarm: (job) => {
    started.push(job)
    return Promise.resolve()
  },
  startPlateauJob: () => Promise.resolve(),
  now: () => NOW,
})

beforeEach(() => {
  sent.length = 0
  started.length = 0
})

afterAll(async () => {
  await pool.end()
})

const newUser = () => `user-${randomUUID()}`

function call(user: string, method: string, path: string, body: unknown) {
  return app.request(`/api/notifications${path}`, {
    method,
    headers: { [TOKEN_HEADER]: `Bearer ${user}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

async function subscribe(user: string) {
  const res = await call(user, 'PUT', '/subscription', {
    endpoint: `https://web.push.apple.com/${randomBytes(16).toString('base64url')}`,
    keys: {
      p256dh: randomBytes(65).toString('base64url'),
      auth: randomBytes(16).toString('base64url'),
    },
    appUrl: 'https://app.test/',
  })
  expect(res.status).toBe(204)
}

const rest = (endsAt: string | null) =>
  endsAt === null ? { endsAt } : { endsAt, title: 'Rest over', body: 'Bench press 60 kg × 8' }

const putRest = (user: string, endsAt: string | null) => call(user, 'PUT', '/rest', rest(endsAt))

const alarmOf = async (user: string) =>
  (await db.select().from(restAlarms).where(eq(restAlarms.userId, user)))[0]

describe('PUT /api/notifications/rest', () => {
  it("records the rest's end and starts its job", async () => {
    const user = newUser()
    await subscribe(user)
    expect((await putRest(user, at(90))).status).toBe(204)

    expect(await alarmOf(user)).toMatchObject({ endsAt: at(90), title: 'Rest over' })
    expect(started).toEqual([{ job: 'rest-alarm', userId: user, endsAt: at(90), setAt: at(0) }])
  })

  it('moves the end when the rest is adjusted, and clears it when the rest ends', async () => {
    const user = newUser()
    await subscribe(user)
    await putRest(user, at(90))
    await putRest(user, at(105))
    expect((await alarmOf(user))?.endsAt).toBe(at(105))

    await putRest(user, null)
    expect(await alarmOf(user)).toBeUndefined()
    expect(started).toHaveLength(2)
  })

  it('starts nothing for a user without a device, or for a rest already over', async () => {
    const user = newUser()
    expect((await putRest(user, at(90))).status).toBe(204)
    await subscribe(user)
    expect((await putRest(user, at(-5))).status).toBe(204)
    expect(started).toHaveLength(0)
    expect(await alarmOf(user)).toBeUndefined()
  })

  it('refuses a rest ending more than two hours ahead, or without its wording', async () => {
    const user = newUser()
    await subscribe(user)
    expect((await putRest(user, at(3 * 3600))).status).toBe(400)
    expect((await call(user, 'PUT', '/rest', { endsAt: at(90) })).status).toBe(400)
    expect(started).toHaveLength(0)
  })

  it("never moves or clears another user's rest", async () => {
    const alice = newUser()
    const bob = newUser()
    await subscribe(alice)
    await putRest(alice, at(90))
    await putRest(bob, null)
    await putRest(bob, at(30))
    expect((await alarmOf(alice))?.endsAt).toBe(at(90))
  })
})

describe('the rest alarm job', () => {
  it('keeps one waiting job when the same rest is sent again, or set back', async () => {
    const user = newUser()
    await subscribe(user)
    for (const endsAt of [at(12), at(12), at(27), at(12)]) await putRest(user, endsAt)
    expect(started).toHaveLength(4)

    // The clock stands still, so a job that still waits would sleep.
    const waiting: RestAlarmJob[] = []
    for (const job of started) {
      const outcome = await runRestAlarm(
        {
          ...clock().deps,
          sleep: () => {
            waiting.push(job)
            return Promise.reject(new Error('still waiting'))
          },
        },
        job,
      ).catch(() => 'waiting')
      expect(outcome).toBe(job === started.at(-1) ? 'waiting' : 'superseded')
    }
    expect(waiting).toEqual([started.at(-1)])
  })

  // A clock that a sleep moves forward, so the job's wait takes no real time.
  function clock(remainingMs = 900_000) {
    let nowMs = NOW.getTime()
    const sleeps: number[] = []
    return {
      sleeps,
      deps: {
        db,
        send,
        start: (job: RestAlarmJob) => {
          started.push(job)
          return Promise.resolve()
        },
        log,
        now: () => new Date(nowMs),
        sleep: (ms: number) => {
          sleeps.push(ms)
          nowMs += ms
          return Promise.resolve()
        },
        remainingMs: () => remainingMs - (nowMs - NOW.getTime()),
      },
    }
  }

  async function alarm(endsAt: string) {
    const user = newUser()
    await subscribe(user)
    await putRest(user, endsAt)
    const job = started.pop()
    if (job === undefined) throw new Error('no rest alarm job started')
    return job
  }

  it('pushes at the end of the rest, opening the workout, and only once', async () => {
    const job = await alarm(at(12))
    const { deps, sleeps } = clock()
    expect(await runRestAlarm(deps, job)).toBe('sent')
    expect(sleeps).toEqual([5000, 5000, 2000])
    expect(sent.map(({ message }) => message.notification)).toEqual([
      {
        title: 'Rest over',
        body: 'Bench press 60 kg × 8',
        navigate: 'https://app.test/workout/session',
      },
    ])

    expect(await runRestAlarm(clock().deps, job)).toBe('superseded')
    expect(sent).toHaveLength(1)
  })

  it('stops without a push when the rest moves or ends during the wait', async () => {
    const job = await alarm(at(60))
    const { deps } = clock()
    const moved = runRestAlarm(
      {
        ...deps,
        sleep: async (ms) => {
          await deps.sleep(ms)
          await putRest(job.userId, at(75))
        },
      },
      job,
    )
    expect(await moved).toBe('superseded')
    expect(sent).toHaveLength(0)
  })

  it('hands a wait longer than its invocation to a new one', async () => {
    const job = await alarm(at(1800))
    const { deps } = clock(60_000)
    expect(await runRestAlarm(deps, job)).toBe('handed_over')
    expect(started).toEqual([job])
    expect(sent).toHaveLength(0)
  })
})
