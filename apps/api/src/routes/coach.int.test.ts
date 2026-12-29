import { randomBytes } from 'node:crypto'

import {
  apiErrorSchema,
  BUILT_IN_EXERCISES,
  type CoachEvent,
  coachEventSchema,
  localDateSchema,
  type CoachRequest,
  TOKEN_HEADER,
  uuidv7,
} from '@gainframe/shared'
import { and, eq } from 'drizzle-orm'
import type { MiddlewareHandler } from 'hono'
import { afterAll, describe, expect, it } from 'vitest'
import { z } from 'zod'

import { aiConfig } from '../ai/config.ts'
import { fakeProvider, type FakeStep, reply, toolUse } from '../ai/fake.ts'
import { usageStore } from '../ai/usage.ts'
import { createApp } from '../app.ts'
import { createCoach } from '../coach/answer.ts'
import type { AppEnv } from '../context.ts'
import { createDatabase, createPool } from '../db/client.ts'
import { aiUsage, workoutExercises, workouts, workoutSets } from '../db/schema.ts'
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

const NOW = new Date('2026-12-02T12:00:00.000Z')
const id = () => uuidv7(NOW.getTime(), randomBytes(10))
const newUser = () => `user-${id()}`
const bench = BUILT_IN_EXERCISES.find((exercise) => exercise.nameEn === 'Barbell bench press')
if (bench === undefined) throw new Error('no bench press')

function setup(steps: readonly FakeStep[]) {
  const lines: string[] = []
  const log = createLogger({ release: 'test', write: (line) => lines.push(line) })
  const provider = fakeProvider(steps)
  const app = createApp({
    log,
    requireUser,
    db,
    deleteIdentity: () => Promise.resolve(),
    generate: () => Promise.reject(new Error('no generate route here')),
    coach: createCoach({ provider, usage: usageStore(db), now: () => NOW }),
    isAiMember: (username) => Promise.resolve(!username.startsWith('no-ai-')),
    notifier: null,
    startRestAlarm: () => Promise.resolve(),
    startPlateauJob: () => Promise.resolve(),
  })
  const aiLine = () =>
    lines
      .map((line) => z.record(z.string(), z.unknown()).parse(JSON.parse(line)))
      .find((l) => l.msg === 'ai call')
  return { app, provider, aiLine, lines }
}

const question = (overrides: Partial<CoachRequest> = {}): CoachRequest => ({
  question: 'Why has my bench stalled?',
  locale: 'en',
  today: localDateSchema.parse('2026-12-02'),
  history: [],
  ...overrides,
})

function ask(app: ReturnType<typeof setup>['app'], userId: string, body: unknown) {
  return app.request('/api/coach', {
    method: 'POST',
    headers: { [TOKEN_HEADER]: `Bearer ${userId}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

// The events of a server-sent event body, each checked against the schema.
async function events(response: Response): Promise<CoachEvent[]> {
  const body = await response.text()
  return body
    .split('\n\n')
    .filter((block) => block.trim() !== '')
    .map((block) => {
      const lines = block.split('\n')
      const event = lines.find((line) => line.startsWith('event: '))?.slice(7)
      const data = coachEventSchema.parse(
        JSON.parse(lines.find((line) => line.startsWith('data: '))?.slice(6) ?? ''),
      )
      expect(event).toBe(data.type)
      return data
    })
}

const answer = (text: string) => reply(JSON.stringify({ kind: 'answer', text }))

async function seedBench(userId: string) {
  const at = '2026-11-25T03:00:00.000Z'
  const row = () => ({
    id: id(),
    userId,
    createdAt: at,
    updatedAt: at,
    deletedAt: null,
    serverVersion: 1,
  })
  const workout = { ...row(), startedAt: at, endedAt: at, planDayId: null, localDate: '2026-11-25' }
  const slot = { ...row(), workoutId: workout.id, exerciseId: bench?.id ?? '', position: 0 }
  await db.insert(workouts).values(workout)
  await db.insert(workoutExercises).values(slot)
  await db.insert(workoutSets).values({
    ...row(),
    workoutExerciseId: slot.id,
    workoutId: workout.id,
    exerciseId: slot.exerciseId,
    position: 0,
    kind: 'working',
    weightKg: 60,
    reps: 5,
    completedAt: at,
  })
}

const calls = async (userId: string) => {
  const [usage] = await db
    .select({ calls: aiUsage.calls })
    .from(aiUsage)
    .where(and(eq(aiUsage.userId, userId), eq(aiUsage.feature, 'coach')))
  return usage?.calls ?? 0
}

describe('POST /api/coach', () => {
  it('reads the data tools, streams the answer and counts one call', async () => {
    const userId = newUser()
    await seedBench(userId)
    const text = 'Your bench sat at 60 kg × 5 on 25 Nov.'
    const { app, provider, aiLine } = setup([
      toolUse([{ name: 'get_workouts', input: { days: 28 } }]),
      answer(text),
    ])
    const response = await ask(app, userId, question())
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toContain('text/event-stream')
    const sent = await events(response)
    expect(sent[0]).toEqual({ type: 'tool', name: 'get_workouts' })
    expect(
      sent
        .filter((event) => event.type === 'text')
        .map((event) => event.text)
        .join(''),
    ).toBe(text)
    expect(sent.at(-1)).toEqual({
      type: 'done',
      reply: { kind: 'answer', text },
      model: aiConfig.features.coach.model,
      promptVersion: aiConfig.features.coach.promptVersion,
    })

    // The second call carries the first reply and the tool's result.
    const second = provider.requests[1]
    expect(second?.cacheSystem).toBe(true)
    expect(second?.tools?.map((tool) => tool.name)).toContain('get_workouts')
    expect(second?.messages.at(-2)).toEqual({
      role: 'assistant',
      content: [{ type: 'tool_use', id: 'toolu_1', name: 'get_workouts', input: { days: 28 } }],
    })
    const result = second?.messages.at(-1)?.content[0]
    expect(result).toMatchObject({ type: 'tool_result', toolUseId: 'toolu_1', isError: false })
    expect(result?.type === 'tool_result' && JSON.parse(result.content)).toMatchObject({
      workoutCount: 1,
    })
    expect(await calls(userId)).toBe(1)
    expect(aiLine()).toMatchObject({ outcome: 'ok', rounds: 2, toolCalls: 1, inputTokens: 400 })
  })

  it("never shows one user's data to another", async () => {
    const owner = newUser()
    await seedBench(owner)
    const { app, provider } = setup([
      toolUse([{ name: 'get_workouts', input: { days: 28, userId: owner } }]),
      toolUse([{ name: 'get_workouts', input: { days: 28 } }]),
      answer('No workouts yet.'),
    ])
    const response = await ask(app, newUser(), question())
    await events(response)
    // A `userId` parameter is rejected, never read; without it the tool reads the caller.
    const rejected = provider.requests[1]?.messages.at(-1)?.content[0]
    expect(rejected).toMatchObject({ type: 'tool_result', isError: true })
    const own = provider.requests[2]?.messages.at(-1)?.content[0]
    expect(own?.type === 'tool_result' && JSON.parse(own.content)).toMatchObject({
      workoutCount: 0,
    })
  })

  it('sends earlier turns as the model wrote them and asks for an answer on the last round', async () => {
    const rounds = aiConfig.coach.toolRoundsMax
    const { app, provider } = setup([
      ...Array.from({ length: rounds }, () => toolUse([{ name: 'get_plans', input: {} }])),
      answer('Rest 3 minutes.'),
    ])
    const history = [{ question: 'How long should I rest?', answer: 'Two to three minutes.' }]
    const sent = await events(await ask(app, newUser(), question({ history })))
    expect(sent.at(-1)).toMatchObject({ type: 'done' })
    const [asked, answered] = provider.requests[0]?.messages ?? []
    expect(JSON.stringify(asked)).toContain('How long should I rest?')
    expect(answered).toEqual({
      role: 'assistant',
      content: [{ type: 'text', text: '{"kind":"answer","text":"Two to three minutes."}' }],
    })
    expect(provider.requests.map((request) => request.toolChoice)).toEqual([
      ...Array.from({ length: rounds }, () => 'auto'),
      'none',
    ])
  })

  it('drops text shown before a tool call and fails cleanly on an invalid reply', async () => {
    const early = {
      ...toolUse([{ name: 'get_plans', input: {} }]),
      text: '{"kind":"answer","text":"Ear',
    }
    const { app, aiLine } = setup([early, reply('{"kind":"answer"')])
    const sent = await events(await ask(app, newUser(), question()))
    expect(sent.map((event) => event.type)).toEqual(['text', 'reset', 'tool', 'error'])
    expect(sent.at(-1)).toEqual({ type: 'error', code: 'ai_failed' })
    expect(aiLine()).toMatchObject({ outcome: 'invalid' })
  })

  it('declines with no text of its own', async () => {
    const { app } = setup([reply('{"kind":"decline"}')])
    const sent = await events(await ask(app, newUser(), question({ question: 'Write a poem.' })))
    expect(sent).toEqual([
      {
        type: 'done',
        reply: { kind: 'decline' },
        model: aiConfig.features.coach.model,
        promptVersion: aiConfig.features.coach.promptVersion,
      },
    ])
  })

  it('refuses without a model call outside the AI group, on a bad body and over the cap', async () => {
    const { app, provider } = setup([])
    const notAllowed = await ask(app, `no-ai-${id()}`, question())
    expect(notAllowed.status).toBe(403)
    expect(apiErrorSchema.parse(await notAllowed.json()).error.code).toBe('ai_not_enabled')

    const bad = await ask(app, newUser(), { ...question(), userId: 'someone-else' })
    expect(bad.status).toBe(400)

    const capped = newUser()
    await db.insert(aiUsage).values({
      userId: capped,
      feature: 'coach',
      day: NOW.toISOString().slice(0, 10),
      calls: aiConfig.features.coach.dailyCap,
    })
    const over = await ask(app, capped, question())
    expect(over.status).toBe(429)
    expect(apiErrorSchema.parse(await over.json()).error.code).toBe('ai_capped')
    expect(provider.requests).toHaveLength(0)
  })
})
