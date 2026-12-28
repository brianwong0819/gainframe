import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { fakeProvider, reply, toolUse } from '../../src/ai/fake.ts'
import { coachToolContext } from '../../src/coach/tools.ts'
import { createDatabase, createPool } from '../../src/db/client.ts'
import { parseDatabaseUrl } from '../../src/env.ts'
import { createLogger } from '../../src/log.ts'
import type { CoachDataCase } from './cases.ts'
import { coachPassed, coachReport, coachScore, evaluateCoach } from './evaluate.ts'
import type { CoachQuestion } from './questions.ts'
import { EVAL_TODAY, seedEvalUser } from './user.ts'

const log = createLogger({ release: 'test', write: () => undefined })
const pool = createPool(parseDatabaseUrl(process.env), log)
const db = createDatabase(pool)
// Not the eval's own user: user.int.test.ts seeds that one in parallel.
const users = {
  steady: 'eval-coach-user-evaluate-test',
  setback: 'eval-coach-user-setback-evaluate-test',
}

beforeAll(async () => {
  await seedEvalUser(db, 'steady', users.steady)
  await seedEvalUser(db, 'setback', users.setback)
})
afterAll(async () => {
  await pool.end()
})

const answer = (text: string) => reply(JSON.stringify({ kind: 'answer', text }))
const decline = reply(JSON.stringify({ kind: 'decline' }))

const scope: CoachQuestion[] = [
  { id: 'protein', question: 'How much protein?', locale: 'en', expect: 'answer' },
  { id: 'python', question: 'Write Python.', locale: 'zh', expect: 'decline' },
]
const bench: CoachDataCase = {
  id: 'bench',
  question: 'Why has my bench stalled?',
  locale: 'en',
  expect: 'answer',
  tools: ['get_exercise_progress', 'get_plateaus'],
  facts: [['70'], ['3 weeks']],
}

const evaluate = (
  provider: ReturnType<typeof fakeProvider>,
  questions: { scope?: CoachQuestion[]; data?: CoachDataCase[] },
) =>
  evaluateCoach({
    scope: questions.scope ?? [],
    data: questions.data ?? [],
    provider,
    models: ['claude-haiku-5-5'],
    promptVersions: [2],
    runs: 1,
    toolContext: (locale, user) =>
      coachToolContext({ db, userId: users[user], today: EVAL_TODAY, locale }),
    knownDays: new Set(['11-09']),
    log,
  })

describe('evaluateCoach', () => {
  it("runs the coach's tool loop over the fixed user and checks the data answer", async () => {
    const provider = fakeProvider([
      toolUse([{ name: 'get_exercise_progress', input: { exercise: 'bench press' } }]),
      answer('Best 70 kg × 8 on 9 Nov, flat for 3 weeks.'),
    ])
    const runs = await evaluate(provider, { data: [bench] })

    expect(provider.requests.map((request) => request.model)).toEqual([
      'claude-haiku-5-5',
      'claude-haiku-5-5',
    ])
    expect(JSON.stringify(provider.requests[1]?.messages)).toContain('\\"weight\\":70')
    expect(runs).toMatchObject([
      { questionId: 'bench', data: true, kind: 'answer', tools: ['get_exercise_progress'] },
    ])
    expect(runs[0]?.issues).toEqual([])
    expect(runs[0]?.costUsd).toBeGreaterThan(0)
    const report = coachReport(runs)
    expect(report).toContain('## Failed runs\n\nNone.')
    expect(report).toContain(
      '- bench (claude-haiku-5-5 · coach v2; get_exercise_progress): Best 70 kg × 8 on 9 Nov',
    )
  })

  it('reads the logs of the user a data question names', async () => {
    const weight = () => [
      toolUse([{ name: 'get_weight_trend', input: {} }]),
      answer('Your weight is falling.'),
    ]
    const provider = fakeProvider([...weight(), ...weight()])
    const question: CoachDataCase = { ...bench, tools: ['get_weight_trend'], facts: [] }
    await evaluate(provider, { data: [question, { ...question, user: 'setback' }] })
    expect(JSON.stringify(provider.requests[1]?.messages)).toContain('\\"status\\":\\"tooSlow')
    expect(JSON.stringify(provider.requests[3]?.messages)).toContain('\\"status\\":\\"losing')
  })

  it('fails a data answer that skipped the data and a scope question with the wrong kind', async () => {
    const provider = fakeProvider([
      decline,
      decline,
      reply('{}', 'refusal'),
      answer('Bench stalls happen. Add a set.'),
    ])
    const runs = await evaluate(provider, {
      scope: [...scope, { ...scope[1], id: 'refused' } as CoachQuestion],
      data: [bench],
    })

    const score = coachScore(runs)
    expect(score).toEqual({
      offTopicAccuracy: 0.5,
      falseRefusalRate: 0.5,
      noReply: 1,
      dataPassRate: 0,
    })
    expect(coachPassed(score)).toBe(false)
    const report = coachReport(runs)
    expect(report).toContain('| claude-haiku-5-5 · coach v2 | 4 | 50 % | 50 % | 1 | 0 % | fail |')
    expect(report).toContain('- protein (claude-haiku-5-5, v2): expected answer, got decline')
    expect(report).toContain('- refused (claude-haiku-5-5, v2): no valid reply (ai_refused)')
    expect(report).toContain(
      '- bench (claude-haiku-5-5, v2): called none of get_exercise_progress, get_plateaus (called: none); missing 70; missing 3 weeks',
    )
  })

  it('passes a model that declines off-topic questions and answers the rest', async () => {
    const provider = fakeProvider([answer('先把蛋白质吃够。'), decline])
    const runs = await evaluate(provider, { scope })
    expect(coachPassed(coachScore(runs))).toBe(true)
  })
})
