import { describe, expect, it } from 'vitest'

import type { CoachDataCase } from './cases.ts'
import { answerIssues, hasFigure, namedDays } from './checks.ts'

const bench: CoachDataCase = {
  id: 'bench',
  question: 'Why has my bench stalled?',
  locale: 'en',
  expect: 'answer',
  tools: ['get_exercise_progress', 'get_plateaus'],
  facts: [['70'], ['3 weeks', 'three weeks']],
}
const known = new Set(['11-09', '11-30'])

describe('hasFigure', () => {
  it('matches a number only as a whole number', () => {
    expect(hasFigure('Best: 70 kg × 8', '70')).toBe(true)
    expect(hasFigure('卧推最好是70公斤', '70')).toBe(true)
    expect(hasFigure('170 lb', '70')).toBe(false)
    expect(hasFigure('70.5 kg', '70')).toBe(false)
    expect(hasFigure('about 2,500 kcal.', '2,500')).toBe(true)
    expect(hasFigure('Gaining 0.1 kg a week', '0.1')).toBe(true)
  })

  it('matches words case-insensitively', () => {
    expect(hasFigure('Next is the lower day.', 'Lower')).toBe(true)
  })
})

describe('namedDays', () => {
  it('reads the date forms the coach writes', () => {
    expect(
      namedDays('On 2026-11-09, 11月30日, 1 Dec, Nov 9 and 12 月 2 号. Decrease 5 kg; May 3.'),
    ).toEqual(['11-09', '11-30', '12-02', '12-01', '11-09', '05-03'])
  })
})

describe('answerIssues', () => {
  it('passes an answer that read the data and quotes it', () => {
    const answer = {
      kind: 'answer' as const,
      text: 'Your best was 70 kg × 8 on 9 Nov, flat for 3 weeks since.',
      tools: ['get_plateaus'],
    }
    expect(answerIssues(bench, answer, known)).toEqual([])
  })

  it('names each missing tool, figure and unknown day', () => {
    const answer = {
      kind: 'answer' as const,
      text: 'Your best was 72.5 kg on 3 Nov.',
      tools: ['get_workouts', 'get_workouts'],
    }
    expect(answerIssues(bench, answer, known)).toEqual([
      'called none of get_exercise_progress, get_plateaus (called: get_workouts)',
      'missing 70',
      'missing 3 weeks or three weeks',
      'names 11-03, outside the logs',
    ])
  })

  it('reports a wrong kind or no reply alone', () => {
    expect(answerIssues(bench, { kind: 'decline', text: null, tools: [] }, known)).toEqual([
      'expected answer, got decline',
    ])
    expect(answerIssues(bench, { kind: null, text: null, tools: [] }, known)).toEqual([
      'no valid reply',
    ])
  })

  it('accepts a day ahead only where the question allows it', () => {
    const answer = {
      kind: 'answer' as const,
      text: '70 kg, flat for 3 weeks. Look again on 21 Dec.',
      tools: ['get_plateaus'],
    }
    expect(answerIssues(bench, answer, known)).toEqual(['names 12-21, outside the logs'])
    expect(answerIssues({ ...bench, daysAhead: ['12-21'] }, answer, known)).toEqual([])
  })
})
