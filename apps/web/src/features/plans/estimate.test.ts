import { describe, expect, it } from 'vitest'

import type { PlanTemplate } from '@gainframe/shared'

import { estimateDayS, estimateTemplateS, itemRestS } from './estimate'

// The built-in barbell bench press, which rests 180 s by default.
const BENCH = '00000000-0000-7000-8000-000000000001'

describe('plan day estimate', () => {
  it("uses the item's rest, else the exercise's default", () => {
    expect(itemRestS({ exerciseId: BENCH, restS: 90 }, [])).toBe(90)
    expect(itemRestS({ exerciseId: BENCH, restS: null }, [])).toBe(180)
  })

  it('rounds a day to five minutes, with five as the least', () => {
    // 3 × (45 + 180) s = 11 min 15 s.
    expect(
      estimateDayS([{ exerciseId: BENCH, restS: null, targetSets: 3, supersetGroup: null }], []),
    ).toBe(600)
    expect(
      estimateDayS([{ exerciseId: BENCH, restS: 0, targetSets: 1, supersetGroup: null }], []),
    ).toBe(300)
    expect(estimateDayS([], [])).toBe(0)
  })

  it('rests once per round of a superset', () => {
    // 6 × 45 s of work and 3 rests of 90 s = 9 min, rounded to 10.
    const member = { exerciseId: BENCH, restS: 90, targetSets: 3, supersetGroup: 0 }
    expect(estimateDayS([member, member], [])).toBe(600)
  })
})

describe('template estimate', () => {
  it('gives the shortest and longest day with default rests', () => {
    const day = (sets: number) => ({
      nameZh: 'A',
      nameEn: 'A',
      items: [{ exerciseId: BENCH, targetSets: sets, repsMin: 6, repsMax: 8 }],
    })
    const template: PlanTemplate = {
      id: 'test',
      split: 'full_body',
      level: 'beginner',
      goal: 'hypertrophy',
      daysPerWeek: 2,
      nameZh: '测试',
      nameEn: 'Test',
      suitsZh: '测试',
      suitsEn: 'Test',
      whyZh: ['测试'],
      whyEn: ['Test'],
      days: [day(3), day(6)],
    }
    // 3 × 225 s ≈ 10 min; 6 × 225 s = 22.5 min, rounded to 25.
    expect(estimateTemplateS(template)).toEqual({ min: 600, max: 1500 })
  })
})
