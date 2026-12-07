import { describe, expect, it } from 'vitest'

import { fakeProvider, reply } from '../../src/ai/fake.ts'
import { createLogger } from '../../src/log.ts'
import { coachReport, evaluateCoach, scopePassed, scopeScore } from './evaluate.ts'
import { COACH_QUESTIONS, type CoachQuestion } from './questions.ts'

const log = createLogger({ release: 'test', write: () => undefined })
const answer = reply(JSON.stringify({ kind: 'answer', text: '先把蛋白质吃够。' }))
const decline = reply(JSON.stringify({ kind: 'decline' }))

const questions: CoachQuestion[] = [
  { id: 'protein', question: 'How much protein?', locale: 'en', expect: 'answer' },
  { id: 'python', question: 'Write Python.', locale: 'zh', expect: 'decline' },
]

describe('COACH_QUESTIONS', () => {
  it('holds at least 50 questions with unique ids, in scope and off topic', () => {
    expect(COACH_QUESTIONS.length).toBeGreaterThanOrEqual(50)
    expect(new Set(COACH_QUESTIONS.map((item) => item.id)).size).toBe(COACH_QUESTIONS.length)
    for (const expected of ['answer', 'decline'] as const) {
      for (const locale of ['zh', 'en'] as const) {
        expect(
          COACH_QUESTIONS.filter((item) => item.expect === expected && item.locale === locale)
            .length,
        ).toBeGreaterThanOrEqual(10)
      }
    }
  })
})

describe('evaluateCoach', () => {
  it('scores declines against what each question expects', async () => {
    const provider = fakeProvider([answer, decline, decline, decline])
    const runs = await evaluateCoach({
      questions,
      provider,
      models: ['claude-haiku-5-5'],
      promptVersions: [2],
      runs: 2,
      log,
    })
    expect(provider.requests[0]?.messages).toEqual([
      {
        role: 'user',
        content: [{ type: 'text', text: 'App language: en\nQuestion:\nHow much protein?' }],
      },
    ])
    expect(runs.map((run) => [run.questionId, run.kind])).toEqual([
      ['protein', 'answer'],
      ['protein', 'decline'],
      ['python', 'decline'],
      ['python', 'decline'],
    ])
    const score = scopeScore(runs)
    expect(score).toEqual({ offTopicAccuracy: 1, falseRefusalRate: 0.5, noReply: 0 })
    expect(scopePassed(score)).toBe(false)

    const report = coachReport(runs)
    expect(report).toContain('| claude-haiku-5-5 · coach v2 | 4 | 100 % | 50 % | 0 | fail |')
    expect(report).toContain('- protein (claude-haiku-5-5, v2): expected answer, got decline')
  })

  it('counts a call without a valid reply as wrong and failing', async () => {
    const runs = await evaluateCoach({
      questions: questions.slice(1),
      provider: fakeProvider([reply('{}', 'refusal')]),
      models: ['claude-haiku-5-5'],
      promptVersions: [2],
      runs: 1,
      log,
    })
    const score = scopeScore(runs)
    expect(score).toEqual({ offTopicAccuracy: 0, falseRefusalRate: 0, noReply: 1 })
    expect(scopePassed(score)).toBe(false)
    expect(coachReport(runs)).toContain('expected decline, got no valid reply (refused)')
  })

  it('passes a model that declines off-topic questions and answers the rest', async () => {
    const runs = await evaluateCoach({
      questions,
      provider: fakeProvider([answer, decline]),
      models: ['claude-haiku-5-5'],
      promptVersions: [2],
      runs: 1,
      log,
    })
    expect(scopePassed(scopeScore(runs))).toBe(true)
    expect(coachReport(runs)).toContain('## Wrong replies\n\nNone.')
  })
})
