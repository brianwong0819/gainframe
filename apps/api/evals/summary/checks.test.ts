import { describe, expect, it } from 'vitest'

import type { WeeklyReport } from '@gainframe/shared'

import { SUMMARY_CASES } from './cases.ts'
import { reportIssues, sameFacts } from './checks.ts'

const facts = {
  workouts: { value: 4, unit: 'workouts' },
  workouts_prev: { value: 3, unit: 'workouts' },
  protein_days_met: { value: 6, unit: 'days' },
} as const

const report = (zh: string, en: string, next = { zh: '多吃蛋白。', en: 'Eat more protein.' }) =>
  ({
    zh: { summary: zh, next: next.zh },
    en: { summary: en, next: next.en },
  }) satisfies WeeklyReport

const good = report(
  '你练了{workouts}，前一周是{workouts_prev}。',
  'You trained {workouts}, against {workouts_prev} the week before.',
)

describe('reportIssues', () => {
  it('passes a report that refers to its main point in both languages', () => {
    expect(reportIssues(good, facts, ['workouts'])).toEqual([])
  })

  it('fails a number written as a word', () => {
    const issues = reportIssues(
      report('你练了{workouts}，多练三次。', 'You trained {workouts}; add one more set.'),
      facts,
      ['workouts'],
    )
    expect(issues).toEqual([
      'zh.summary: a number written as a word',
      'en.summary: a number written as a word',
    ])
  })

  it('lets through words that only look like numbers', () => {
    const issues = reportIssues(
      report('下一周一起把{workouts}保持住。', 'Keep {workouts} as one focus, someone said.'),
      facts,
      ['workouts'],
    )
    expect(issues).toEqual([])
  })

  it('reads 一次 as "a" in the focus, but not as an amount to add or a past count', () => {
    const next = (zh: string) => ({ zh, en: 'Log at least one full workout.' })
    const focus = (zh: string) =>
      reportIssues(report(good.zh.summary, good.en.summary, next(zh)), facts, ['workouts'])
    expect(focus('本周至少完成一次完整训练。')).toEqual([])
    for (const zh of ['每个动作多做一组。', '再练一次腿。', '每周加练一天。', '完成三次训练。']) {
      expect(focus(zh)).toEqual(['zh.next: a number written as a word'])
    }
    expect(
      reportIssues(report('{workouts}里只有一次达标。', good.en.summary), facts, ['workouts']),
    ).toEqual(['zh.summary: a number written as a word'])
  })

  it('fails a unit the app already writes after a reference', () => {
    const issues = reportIssues(
      report('你练了{workouts}次，蛋白达标{protein_days_met}天。', 'You did {workouts} workouts.'),
      facts,
      ['workouts'],
    )
    expect(issues).toEqual([
      'zh.summary: a unit written after {workouts}',
      'zh.summary: a unit written after {protein_days_met}',
      'en.summary: a unit written after {workouts}',
    ])
  })

  it('fails spaces around a zh reference, emoji and markdown', () => {
    const issues = reportIssues(
      report('你练了 {workouts} ，很稳💪', '**You** trained {workouts}.'),
      facts,
      ['workouts'],
    )
    expect(issues).toEqual([
      'zh.summary: a space next to a reference',
      'zh.summary: an emoji',
      'en.summary: markdown',
    ])
  })

  it('fails a report that misses its main point', () => {
    expect(reportIssues(good, facts, ['protein_days_met'])).toEqual([
      'zh: refers to none of {protein_days_met}',
      'en: refers to none of {protein_days_met}',
    ])
  })
})

describe('sameFacts', () => {
  it('compares the facts both languages refer to', () => {
    expect(sameFacts(good)).toBe(true)
    expect(sameFacts(report('你练了{workouts}。', good.en.summary))).toBe(false)
  })
})

describe('SUMMARY_CASES', () => {
  it('only expects facts that their snapshot has', () => {
    for (const item of SUMMARY_CASES) {
      for (const name of item.mentions) expect(item.snapshot.facts).toHaveProperty(name)
    }
  })

  it('has unique ids', () => {
    const ids = SUMMARY_CASES.map((item) => item.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})
