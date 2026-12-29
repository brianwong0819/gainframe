import { randomUUID } from 'node:crypto'

import {
  adminConfig,
  type AiAccess,
  aiAccessSchema,
  apiErrorSchema,
  TOKEN_HEADER,
} from '@gainframe/shared'
import { eq } from 'drizzle-orm'
import type { MiddlewareHandler } from 'hono'
import { afterAll, describe, expect, it } from 'vitest'

import { deleteUserRows } from '../account/delete.ts'
import { answerAiRequest } from '../admin/accounts.ts'
import { createApp } from '../app.ts'
import type { AppEnv } from '../context.ts'
import { createDatabase, createPool } from '../db/client.ts'
import { syncState } from '../db/schema.ts'
import { parseDatabaseUrl } from '../env.ts'
import { createLogger } from '../log.ts'

const log = createLogger({ release: 'test', write: () => undefined })
const pool = createPool(parseDatabaseUrl(process.env), log)
const db = createDatabase(pool)
const DAY_MS = 86_400_000
const START = new Date('2026-12-29T06:00:00.000Z')
let now = START
const later = (days: number) => new Date(START.getTime() + days * DAY_MS)

// Stands in for auth.ts: the token is the user's `sub`; the user name differs
// from it, as a Google-only user's does.
const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  const sub = c.req.header(TOKEN_HEADER)?.replace('Bearer ', '') ?? ''
  c.set('userId', sub)
  c.set('username', `name-of-${sub}`)
  return next()
}
// The user pool's `ai` group, by user name.
const members = new Set<string>()
const app = createApp({
  log,
  requireUser,
  db,
  deleteIdentity: () => Promise.resolve(),
  generate: () => Promise.reject(new Error('a request for access calls no model')),
  coach: {
    reserve: () => Promise.reject(new Error('no coach route here')),
    answer: () => Promise.reject(new Error('no coach route here')),
  },
  isAiMember: (username) => Promise.resolve(members.has(username)),
  notifier: null,
  startRestAlarm: () => Promise.resolve(),
  startPlateauJob: () => Promise.resolve(),
  now: () => now,
})

afterAll(async () => {
  await pool.end()
})

const newUser = () => `user-${randomUUID()}`
const call = (user: string, method: 'GET' | 'POST', path = '/api/ai-access') =>
  app.request(path, { method, headers: { [TOKEN_HEADER]: `Bearer ${user}` } })

async function access(user: string, method: 'GET' | 'POST' = 'GET'): Promise<AiAccess> {
  const response = await call(user, method)
  expect(response.status).toBe(200)
  return aiAccessSchema.parse(await response.json())
}

const rowOf = async (user: string) =>
  (await db.select().from(syncState).where(eq(syncState.userId, user)))[0]

describe('/api/ai-access', () => {
  it('records one request, which keeps its date and leaves other users alone', async () => {
    now = START
    const [user, other] = [newUser(), newUser()]
    expect(await access(user)).toEqual({ state: 'none' })
    expect(await rowOf(user)).toBeUndefined()

    const requested = { state: 'requested', requestedAt: START.toISOString() }
    expect(await access(user, 'POST')).toEqual(requested)
    now = later(1)
    expect(await access(user, 'POST')).toEqual(requested)
    expect(await access(user)).toEqual(requested)
    expect(await access(other)).toEqual({ state: 'none' })
  })

  it('keeps one request when two arrive together', async () => {
    now = START
    const user = newUser()
    const answers = await Promise.all([access(user, 'POST'), access(user, 'POST')])
    expect(answers[0]).toEqual(answers[1])
  })

  it('does not open AI by asking', async () => {
    const user = newUser()
    await access(user, 'POST')
    const response = await call(user, 'POST', '/api/food/estimate')
    expect(response.status).toBe(403)
    expect(apiErrorSchema.parse(await response.json()).error.code).toBe('ai_not_enabled')
  })

  it('follows the group at once, with the same token', async () => {
    const user = newUser()
    const estimate = async () => (await call(user, 'POST', '/api/food/estimate')).status
    members.add(`name-of-${user}`)
    expect(await access(user, 'POST')).toEqual({ state: 'allowed' })
    expect(await rowOf(user)).toBeUndefined()
    // Past the access check, the empty body is refused.
    expect(await estimate()).toBe(400)
    members.delete(`name-of-${user}`)
    expect(await access(user)).toEqual({ state: 'none' })
    expect(await estimate()).toBe(403)
  })

  it('takes a new request only some time after a refusal', async () => {
    now = START
    const user = newUser()
    await access(user, 'POST')
    await answerAiRequest(db, user, START)
    const declined = {
      state: 'declined',
      askAgainAt: later(adminConfig.aiAskAgainDays).toISOString(),
    }
    expect(await access(user)).toEqual(declined)
    expect(await access(user, 'POST')).toEqual(declined)

    now = later(adminConfig.aiAskAgainDays)
    expect(await access(user)).toEqual({ state: 'none' })
    expect(await access(user, 'POST')).toEqual({
      state: 'requested',
      requestedAt: now.toISOString(),
    })
  })

  it('refuses the token of a deleted account without bringing its row back', async () => {
    const user = newUser()
    await deleteUserRows(db, user, START)
    expect((await call(user, 'POST')).status).toBe(401)
    expect(await rowOf(user)).toBeUndefined()
  })
})
