import { randomUUID } from 'node:crypto'

import { CLIENT_ERROR_REPORT_MAX, type ClientError, TOKEN_HEADER } from '@gainframe/shared'
import type { MiddlewareHandler } from 'hono'
import { afterAll, describe, expect, it } from 'vitest'
import { z } from 'zod'

import { createApp } from '../app.ts'
import type { AppEnv } from '../context.ts'
import { createDatabase, createPool } from '../db/client.ts'
import { parseDatabaseUrl } from '../env.ts'
import { errorBody } from '../error-body.ts'
import { createLogger } from '../log.ts'
import { CLIENT_ERRORS_PER_DAY } from './client-errors.ts'

const pool = createPool(
  parseDatabaseUrl(process.env),
  createLogger({ release: 'test', write: () => undefined }),
)
const db = createDatabase(pool)

afterAll(async () => {
  await pool.end()
})

const lineSchema = z.record(z.string(), z.unknown())

function setup() {
  // The database is shared with earlier runs, so each test has its own users.
  const userA = `user-${randomUUID()}`
  const userB = `user-${randomUUID()}`
  const clock = { now: new Date('2026-12-22T12:00:00.000Z') }
  const lines: string[] = []
  const log = createLogger({ release: 'test-sha', write: (line) => lines.push(line) })
  // Stands in for auth.ts: each test token is one user.
  const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
    const user = { 'Bearer token-a': userA, 'Bearer token-b': userB }[
      c.req.header(TOKEN_HEADER) ?? ''
    ]
    if (user === undefined) {
      return c.json(errorBody('unauthorized', 'Sign-in required', c.var.requestId), 401)
    }
    c.set('userId', user)
    return next()
  }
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
    notifier: null,
    startRestAlarm: () => Promise.resolve(),
    startPlateauJob: () => Promise.resolve(),
    now: () => clock.now,
  })
  const logs = () => lines.map((line) => lineSchema.parse(JSON.parse(line)))
  const reported = () => logs().filter((line) => line.msg === 'client error')
  return { app, logs, reported, userA, userB, clock }
}

const crash: ClientError = {
  source: 'boundary',
  message: 'Cannot read properties of undefined',
  stack: 'TypeError: Cannot read properties of undefined\n    at Summary',
  route: '/workout/summary',
  release: 'web-sha',
  at: '2026-11-23T06:00:00.000Z',
}
const failedRequest: ClientError = {
  ...crash,
  source: 'api',
  message: 'POST /api/sync/push answered 503 (request r-1)',
  stack: null,
}

function post(app: ReturnType<typeof setup>['app'], body: unknown, token = 'Bearer token-a') {
  return app.request('/api/client-errors', {
    method: 'POST',
    headers: { [TOKEN_HEADER]: token, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

describe('POST /api/client-errors', () => {
  it('logs each entry as source web: a crash as an error, a failed request as a warning', async () => {
    const { app, logs, reported, userA } = setup()
    const res = await post(app, { errors: [crash, failedRequest] })

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ received: 2 })
    expect(reported()).toEqual([
      expect.objectContaining({
        level: 'error',
        source: 'web',
        userId: userA,
        clientSource: 'boundary',
        errorMessage: crash.message,
        stack: crash.stack,
        clientRoute: '/workout/summary',
        clientRelease: 'web-sha',
      }),
      expect.objectContaining({ level: 'warn', source: 'web', clientSource: 'api' }),
    ])
    expect(logs().at(-1)).toMatchObject({ msg: 'request', route: '/api/client-errors' })
  })

  it('logs the user of the token, never a user named in the body', async () => {
    const { app, reported, userA, userB } = setup()
    await post(app, { errors: [{ ...crash, userId: userA }], userId: userA }, 'Bearer token-b')

    expect(reported().map((line) => line.userId)).toEqual([userB])
  })

  it('requires a signed-in user', async () => {
    const { app, reported } = setup()
    const res = await post(app, { errors: [crash] }, 'Bearer unknown')

    expect(res.status).toBe(401)
    expect(reported()).toEqual([])
  })

  it('refuses an empty, invalid or oversized report without logging it', async () => {
    const { app, reported } = setup()
    const tooMany = Array.from({ length: CLIENT_ERROR_REPORT_MAX + 1 }, () => crash)
    const statuses = await Promise.all(
      [
        { errors: [] },
        { errors: [{ ...crash, route: 'https://example.com/x' }] },
        { errors: tooMany },
        { errors: [{ ...crash, message: 'x'.repeat(200 * 1024) }] },
      ].map(async (body) => (await post(app, body)).status),
    )

    expect(statuses).toEqual([400, 400, 400, 413])
    expect(reported()).toEqual([])
  })
  it('drops the entries over the daily cap with one warning, per user and UTC day', async () => {
    const { app, logs, reported, userA, clock } = setup()
    const warnings = () => logs().filter((line) => line.msg === 'client errors over the daily cap')
    // One short of the cap, so the report that crosses it is logged in part.
    const batches = Math.floor(CLIENT_ERRORS_PER_DAY / CLIENT_ERROR_REPORT_MAX)
    const batch = Array.from({ length: CLIENT_ERROR_REPORT_MAX }, () => crash)
    await post(app, { errors: batch.slice(1) })
    await Promise.all(Array.from({ length: batches - 1 }, async () => post(app, { errors: batch })))
    expect(reported()).toHaveLength(CLIENT_ERRORS_PER_DAY - 1)
    expect(warnings()).toEqual([])

    // The device hears the same answer, so it does not send the entries again.
    const crossing = await Promise.all([1, 2, 3].map(async () => post(app, { errors: batch })))
    expect(await Promise.all(crossing.map((res) => res.json()))).toEqual(
      crossing.map(() => ({ received: CLIENT_ERROR_REPORT_MAX })),
    )
    expect(reported()).toHaveLength(CLIENT_ERRORS_PER_DAY)
    expect(warnings()).toEqual([
      expect.objectContaining({ level: 'warn', userId: userA, cap: CLIENT_ERRORS_PER_DAY }),
    ])

    // Another user, and the same user on the next day, have their own count.
    await post(app, { errors: [crash] }, 'Bearer token-b')
    clock.now = new Date('2026-12-23T00:00:00.000Z')
    await post(app, { errors: [crash] })
    expect(reported()).toHaveLength(CLIENT_ERRORS_PER_DAY + 2)
    expect(warnings()).toHaveLength(1)
  })

  it('warns once when a report ends exactly at the cap and more follow', async () => {
    const { app, logs, reported } = setup()
    const batch = Array.from({ length: CLIENT_ERROR_REPORT_MAX }, () => crash)
    for (let sent = 0; sent < CLIENT_ERRORS_PER_DAY; sent += batch.length) {
      await post(app, { errors: batch })
    }
    await post(app, { errors: [crash] })
    await post(app, { errors: [crash] })

    expect(reported()).toHaveLength(CLIENT_ERRORS_PER_DAY)
    expect(logs().filter((line) => line.msg === 'client errors over the daily cap')).toHaveLength(1)
  })
})
