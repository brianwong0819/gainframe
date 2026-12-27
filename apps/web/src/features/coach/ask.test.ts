import { type CoachEvent, type CoachRequest, localDateSchema } from '@gainframe/shared'
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { type ApiClient, type ApiRequest, ApiRequestError } from '../../api/client'
import { COACH_TURNS_KEPT, coachTurns, startCoachTurn } from '../../db/coach-turns'
import { GainframeDb } from '../../db/schema'

import { askCoach, settleInterruptedTurns } from './ask'

const today = localDateSchema.parse('2026-12-07')
const NOW = new Date('2026-12-07T10:00:00.000Z')
const question = { question: 'Why has my bench stalled?', locale: 'en' as const, today }

const sse = (events: CoachEvent[]) =>
  new Response(events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(''))

const done = (text: string): CoachEvent => ({
  type: 'done',
  reply: { kind: 'answer', text },
  model: 'fake',
  promptVersion: 2,
})

let db: GainframeDb
let sent: ApiRequest[]
let reported: unknown[]
let online: boolean
// What the fake API answers to the next stream request.
let answer: () => Promise<Response>

const api: ApiClient = {
  request: () => Promise.reject(new Error('not used')),
  stream: (request) => {
    sent.push(request)
    return answer()
  },
}

const ask = () =>
  askCoach(
    {
      db,
      api,
      isOnline: () => online,
      report: (reason) => reported.push(reason),
      now: () => new Date(NOW.getTime() + sent.length * 1000),
    },
    question,
  )

beforeEach(() => {
  db = new GainframeDb('test', { indexedDB: new IDBFactory(), IDBKeyRange })
  sent = []
  reported = []
  online = true
})

afterEach(() => {
  db.close()
})

describe('askCoach', () => {
  it('keeps the data read and the checked reply, which replaces the streamed text', async () => {
    answer = () =>
      Promise.resolve(
        sse([
          { type: 'tool', name: 'get_exercise_progress' },
          { type: 'text', text: 'Draft' },
          { type: 'reset' },
          { type: 'tool', name: 'get_workouts' },
          { type: 'tool', name: 'get_exercise_progress' },
          { type: 'text', text: 'Bench ' },
          done('Bench 62.5 kg × 6 since 9 Nov.'),
        ]),
      )
    await ask()
    expect(await coachTurns(db)).toEqual([
      expect.objectContaining({
        question: question.question,
        status: 'answered',
        answer: 'Bench 62.5 kg × 6 since 9 Nov.',
        reading: ['get_exercise_progress', 'get_workouts'],
        failure: null,
      }),
    ])
    expect(sent[0]).toMatchObject({ method: 'POST', path: '/api/coach' })
    expect(reported).toEqual([])
  })

  it('sends the last answered turns as history, oldest first, and leaves out other outcomes', async () => {
    for (const text of ['one', 'two', 'three', 'four']) {
      answer = () => Promise.resolve(sse([done(text)]))
      await ask()
    }
    answer = () =>
      Promise.resolve(
        sse([{ type: 'done', reply: { kind: 'decline' }, model: 'fake', promptVersion: 2 }]),
      )
    await ask()
    answer = () => Promise.resolve(sse([done('five')]))
    await ask()
    const body = sent.at(-1)?.body as CoachRequest
    expect(body.history.map(({ answer: text }) => text)).toEqual(['two', 'three', 'four'])
    expect((await coachTurns(db)).map(({ status }) => status)).toEqual([
      'answered',
      'answered',
      'answered',
      'answered',
      'declined',
      'answered',
    ])
  })

  it('keeps only the newest questions', async () => {
    for (let index = 0; index < COACH_TURNS_KEPT; index += 1) {
      await startCoachTurn(db, `q${String(index)}`, new Date(NOW.getTime() + index))
    }
    await startCoachTurn(db, 'newest', new Date(NOW.getTime() + COACH_TURNS_KEPT))
    const turns = await coachTurns(db)
    expect(turns).toHaveLength(COACH_TURNS_KEPT)
    expect(turns[0]?.question).toBe('q1')
    expect(turns.at(-1)?.question).toBe('newest')
  })

  it.each([
    [
      'the API refuses an account outside the AI group',
      () => Promise.reject(new ApiRequestError(403, 'ai_not_enabled', 'r1')),
      'notEnabled',
    ],
    [
      'the daily cap is reached',
      () => Promise.reject(new ApiRequestError(429, 'ai_capped', 'r1')),
      'capped',
    ],
    [
      'the stream reports the cap',
      () => Promise.resolve(sse([{ type: 'error', code: 'ai_capped' }])),
      'capped',
    ],
  ] as const)('fails the turn when %s', async (_, reply, failure) => {
    answer = reply
    await ask()
    expect((await coachTurns(db))[0]).toMatchObject({ status: 'failed', failure })
  })

  it('fails the turn as offline when the request cannot leave the device', async () => {
    online = false
    answer = () => Promise.reject(new TypeError('Failed to fetch'))
    await ask()
    expect((await coachTurns(db))[0]).toMatchObject({ status: 'failed', failure: 'offline' })
    expect(reported).toEqual([])
  })

  it('fails the turn as offline when the connection drops during the answer', async () => {
    const dropped = new ReadableStream({
      start: (controller) => {
        controller.error(new TypeError('Load failed'))
      },
    })
    answer = () => Promise.resolve(new Response(dropped))
    await ask()
    expect((await coachTurns(db))[0]).toMatchObject({ status: 'failed', failure: 'offline' })
    expect(reported).toEqual([])
  })

  it('fails and records a stream that ends without a reply', async () => {
    answer = () => Promise.resolve(sse([{ type: 'text', text: 'Bench' }]))
    await ask()
    expect((await coachTurns(db))[0]).toMatchObject({ status: 'failed', failure: 'failed' })
    expect(reported).toHaveLength(1)
  })

  it('asks for a sign-in in a build without one', async () => {
    await askCoach({ db, api: null, isOnline: () => true, report: () => undefined }, question)
    expect((await coachTurns(db))[0]).toMatchObject({ status: 'failed', failure: 'signIn' })
  })

  it('fails turns left answering by a closed app, but not one still streaming', async () => {
    await startCoachTurn(db, 'cut off', new Date(NOW.getTime() - 60_000))
    let release: (response: Response) => void = () => undefined
    answer = () =>
      new Promise((resolve) => {
        release = resolve
      })
    const asking = ask()
    await expect.poll(() => sent.length).toBe(1)
    await settleInterruptedTurns(db)
    expect((await coachTurns(db)).map(({ status }) => status)).toEqual(['failed', 'answering'])
    release(sse([done('Bench')]))
    await asking
    expect((await coachTurns(db))[1]?.status).toBe('answered')
  })
})
