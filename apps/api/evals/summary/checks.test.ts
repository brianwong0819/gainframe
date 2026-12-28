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
    expect(focus('给背部加几组。')).toEqual([])
    for (const zh of [
      '每个动作多做一组。',
      '再练一次腿。',
      '每周加练一天。',
      '各加一两组。',
      '加十几组。',
      '完成三次训练。',
    ]) {
      expect(focus(zh)).toEqual(['zh.next: a number written as a word'])
    }
    expect(
      reportIssues(report('{workouts}里只有一次达标。', good.en.summary), facts, ['workouts']),
    ).toEqual(['zh.summary: a number written as a word'])
  })

  it('fails a unit said twice where filling in the figures does not mend it', () => {
    const issues = (zh: string, en: string) => reportIssues(report(zh, en), facts, ['workouts'])
    expect(issues('你训练{workouts}次。', 'You did {workouts} workouts.')).toEqual([])
    expect(issues('从{workouts_prev}增至{workouts}。', good.en.summary)).toEqual([])
    expect(issues('蛋白达标{protein_days_met}个，练了{workouts}。', good.en.summary)).toEqual([
      'zh.summary: a unit said twice',
    ])
    expect(issues('训练增至{workouts}。', good.en.summary)).toEqual([])
    expect(issues('训练日{workouts}。', 'You did {workouts} of good workouts.')).toEqual([
      'zh.summary: a unit said twice',
      'en.summary: a unit said twice',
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

describe('the words a case asks for', () => {
  const issuesOf = (id: string, zh: string, en: string) => {
    const item = SUMMARY_CASES.find((each) => each.id === id)
    if (item === undefined) throw new Error(id)
    return reportIssues(report(zh, en), item.snapshot.facts, item.mentions, item)
  }

  it.each(['gain-likely-muscle', 'waist-grew-fast'])(
    'takes a likely gain, and fails a certain one or one of body fat: %s',
    (id) => {
      const zh = '这{gain_weeks}里体重{gain_weight}、腰{gain_waist}，涨的'
      const en = 'Over {gain_weeks}, weight {gain_weight} and waist {gain_waist}: '
      expect(issuesOf(id, `${zh}多半是肌肉。`, `${en}most of it is likely muscle.`)).toEqual([])
      expect(issuesOf(id, `${zh}可能脂肪偏多。`, `${en}more of it may be fat.`)).toEqual([])
      expect(issuesOf(id, `${zh}是肌肉。`, `${en}it is muscle.`)).toEqual([
        expect.stringContaining('zh: says none of'),
        expect.stringContaining('en: says none of'),
      ])
      expect(
        issuesOf(id, `${zh}可能和不练时差不多。`, `${en}likely what training alone would give.`),
      ).toEqual(['zh: says "不练"', 'en: says "training alone"'])
      expect(issuesOf(id, `${zh}可能是体脂。`, `${en}it may be body fat.`)).toEqual([
        'zh: says "体脂"',
        'en: says "body fat"',
      ])
    },
  )

  it('fails a week after a lighter one that is called a rise', () => {
    const issues = (zh: string, en: string) => issuesOf('after-lighter-week', zh, en)
    expect(
      issues(
        '前一周是轻松周，这周恢复正常训练，完成{workouts}、{sets_done}。',
        'After a lighter week you were back to your usual training: {workouts} and {sets_done}.',
      ),
    ).toEqual([])
    expect(
      issues(
        '完成{workouts}，比前一周的轻松周多。',
        'You did {workouts}, up from the lighter week before.',
      ),
    ).toEqual(['zh: says "比前一周"', 'en: says "up from"'])
    expect(issues('完成{workouts}。', 'You did {workouts}.')).toHaveLength(2)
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
