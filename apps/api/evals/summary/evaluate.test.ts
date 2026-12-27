import { describe, expect, it } from 'vitest'

import { fakeProvider, reply } from '../../src/ai/fake.ts'
import { createLogger } from '../../src/log.ts'
import { SUMMARY_CASES } from './cases.ts'
import { evaluateSummary, summaryReport } from './evaluate.ts'

const log = createLogger({ release: 'test', write: () => undefined })
const [first] = SUMMARY_CASES
if (first === undefined) throw new Error('No summary cases')

const text = (zh: string, en: string) =>
  reply(
    JSON.stringify({
      zh: { summary: zh, next: '下周保持。' },
      en: { summary: en, next: 'Keep it up next week.' },
    }),
  )

describe('evaluateSummary', () => {
  it('checks each run and counts a retried reply as valid', async () => {
    const provider = fakeProvider([
      text('你练了{workouts}。', 'You trained {workouts}.'),
      text('你练了4次。', 'You trained 4 times.'),
      text('你练了{workouts}，多练三次。', 'You trained {workouts}.'),
    ])
    const runs = await evaluateSummary({
      cases: [first],
      provider,
      models: ['claude-haiku-5-5'],
      promptVersions: [1],
      runs: 2,
      log,
    })
    expect(provider.requests.map((request) => request.model)).toEqual([
      'claude-haiku-5-5',
      'claude-haiku-5-5',
      'claude-haiku-5-5',
    ])
    expect(runs.map((run) => [run.outcome, run.issues])).toEqual([
      ['ok', []],
      ['retried', ['zh.summary: a number written as a word']],
    ])
    expect(runs[0]?.costUsd).toBeGreaterThan(0)

    const report = summaryReport(runs, [first])
    expect(report).toContain(
      '| claude-haiku-5-5 · weekly v1 | 2 | 50 % | 50 % | 100 % | $0.0000 | 40 |',
    )
    expect(report).toContain(`- ${first.id} (claude-haiku-5-5, v1): zh.summary: a number`)
    expect(report).toContain('- zh: 你练了 4 次训练。 下周保持。')
    expect(report).toContain('- en: You trained 4 workouts. Keep it up next week.')
  })

  it('reports a call without a valid reply as a failed run, with its stop reason', async () => {
    const runs = await evaluateSummary({
      cases: [first],
      provider: fakeProvider([reply('{"zh":', 'max_tokens')]),
      models: ['claude-haiku-5-5'],
      promptVersions: [1],
      runs: 1,
      log,
    })
    expect(runs.map((run) => [run.outcome, run.issues, run.sameFacts])).toEqual([
      ['invalid', ['no valid reply (invalid, stop reason max_tokens)'], null],
    ])
  })

  it('says what the schema refused in a reply, and shows the reply', async () => {
    const written = text('你练了4次。', 'You trained {workouts}.')
    const runs = await evaluateSummary({
      cases: [first],
      provider: fakeProvider([written, written]),
      models: ['claude-haiku-5-5'],
      promptVersions: [1],
      runs: 1,
      log,
    })
    expect(runs[0]?.issues).toEqual([
      'no valid reply (invalid, stop reason end_turn)',
      'zh.summary: a number written outside a reference',
    ])
    expect(summaryReport(runs, [first])).toContain('你练了4次。')
  })
})
