import { randomUUID } from 'node:crypto'

import {
  apiErrorSchema,
  BUILT_IN_EXERCISES,
  EXERCISE_LOOKUPS_PER_DAY,
  exerciseLookupResponseSchema,
  TOKEN_HEADER,
} from '@gainframe/shared'
import type { MiddlewareHandler } from 'hono'
import { afterAll, describe, expect, it } from 'vitest'

import { fakeProvider, type FakeStep, reply } from '../ai/fake.ts'
import { createAi } from '../ai/generate.ts'
import { usageStore } from '../ai/usage.ts'
import { createApp } from '../app.ts'
import type { AppEnv } from '../context.ts'
import { createDatabase, createPool } from '../db/client.ts'
import { parseDatabaseUrl } from '../env.ts'
import { createLogger } from '../log.ts'

const pool = createPool(parseDatabaseUrl(process.env), createLogger({ release: 'test' }))
const db = createDatabase(pool)

afterAll(async () => {
  await pool.end()
})

// Stands in for auth.ts: the token is the user's `sub`; a user whose `sub`
// starts with `no-ai-` is not in the AI group.
const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  const userId = c.req.header(TOKEN_HEADER)?.replace('Bearer ', '') ?? ''
  c.set('userId', userId)
  c.set('username', userId)
  return next()
}

function setup(steps: readonly FakeStep[]) {
  const provider = fakeProvider(steps)
  const app = createApp({
    log: createLogger({ release: 'test', write: () => undefined }),
    requireUser,
    db,
    deleteIdentity: () => Promise.resolve(),
    generate: createAi({ provider, usage: usageStore(db) }),
    coach: {
      reserve: () => Promise.reject(new Error('no coach route here')),
      answer: () => Promise.reject(new Error('no coach route here')),
    },
    isAiMember: (username) => Promise.resolve(!username.startsWith('no-ai-')),
    notifier: null,
    startRestAlarm: () => Promise.resolve(),
    startPlateauJob: () => Promise.resolve(),
  })
  return { app, provider }
}

const newUser = () => `user-${randomUUID()}`

const lookup = (app: ReturnType<typeof setup>['app'], userId: string, body: unknown) =>
  app.request('/api/exercises/lookup', {
    method: 'POST',
    headers: { [TOKEN_HEADER]: `Bearer ${userId}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })

const machineRowAt = BUILT_IN_EXERCISES.findIndex((e) => e.nameEn === 'Machine row') + 1
const builtInReply = (builtIn: number, builtInName: string) =>
  reply(
    JSON.stringify({
      kind: 'builtIn',
      builtIn,
      builtInName,
      nameEn: null,
      nameZh: null,
      muscle: null,
      secondaryMuscles: [],
      equipment: null,
      restS: null,
      cuesEn: [],
      cuesZh: [],
      confidence: 'high',
    }),
  )

describe('POST /api/exercises/lookup', () => {
  it('answers with the built-in exercise a typed name stands for', async () => {
    const { app, provider } = setup([builtInReply(machineRowAt, 'Machine row')])
    const response = await lookup(app, newUser(), { name: 'double track row pull back' })
    expect(response.status).toBe(200)
    const body = exerciseLookupResponseSchema.parse(await response.json())
    expect(body.answer).toEqual({
      kind: 'builtIn',
      exerciseId: BUILT_IN_EXERCISES[machineRowAt - 1]?.id,
      confidence: 'high',
    })
    const [request] = provider.requests
    expect(request?.messages[0]?.content).toEqual([
      { type: 'text', text: 'Typed name: double track row pull back' },
    ])
  })

  it('retries once when the number and the name disagree', async () => {
    const { app, provider } = setup([
      builtInReply(1, 'Machine row'),
      builtInReply(machineRowAt, 'Machine row'),
    ])
    const response = await lookup(app, newUser(), { name: 'double track row' })
    expect(response.status).toBe(200)
    expect(provider.requests).toHaveLength(2)
  })

  it('refuses a user outside the AI group without calling the model', async () => {
    const { app, provider } = setup([])
    const response = await lookup(app, `no-ai-${randomUUID()}`, { name: 'double track row' })
    expect(response.status).toBe(403)
    expect(apiErrorSchema.parse(await response.json()).error.code).toBe('ai_not_enabled')
    expect(provider.requests).toHaveLength(0)
  })

  it('refuses a blank or overlong name', async () => {
    const { app, provider } = setup([])
    expect((await lookup(app, newUser(), { name: '  ' })).status).toBe(400)
    expect((await lookup(app, newUser(), { name: 'x'.repeat(81) })).status).toBe(400)
    expect(provider.requests).toHaveLength(0)
  })

  it('stops at the daily cap', async () => {
    const steps = Array.from({ length: EXERCISE_LOOKUPS_PER_DAY }, () =>
      builtInReply(machineRowAt, 'Machine row'),
    )
    const { app, provider } = setup(steps)
    const userId = newUser()
    for (const name of steps.map((_, call) => `row ${String(call)}`)) {
      expect((await lookup(app, userId, { name })).status).toBe(200)
    }
    const capped = await lookup(app, userId, { name: 'row' })
    expect(capped.status).toBe(429)
    expect(apiErrorSchema.parse(await capped.json()).error.code).toBe('ai_capped')
    expect(provider.requests).toHaveLength(EXERCISE_LOOKUPS_PER_DAY)
  })
})
