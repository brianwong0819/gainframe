import { describe, expect, it } from 'vitest'

import type { PlanTemplate } from '@gainframe/shared'

import { estimateDayS, estimateRemainingS, estimateTemplateS, itemRestS } from './estimate'

// The built-in barbell bench press, which rests 180 s by default.
const BENCH = '00000000-0000-7000-8000-000000000001'
// The built-in plank (a hold, 60 s rest) and stair climber (cardio).
const PLANK = '00000000-0000-7000-8000-000000000158'
const CLIMBER = '00000000-0000-7000-8000-000000000164'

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

  it('counts half the sets of a lighter day', () => {
    // 2 of 4 sets: 2 × 45 s of work and 2 rests of 300 s = 11 min 30 s.
    const item = { exerciseId: BENCH, restS: 300, targetSets: 4, supersetGroup: null }
    expect(estimateDayS([item], [], true)).toBe(600)
    expect(estimateDayS([item], [])).toBe(1500)
  })

  it('rests once per round of a superset', () => {
    // 6 × 45 s of work and 3 rests of 90 s = 9 min, rounded to 10.
    const member = { exerciseId: BENCH, restS: 90, targetSets: 3, supersetGroup: 0 }
    expect(estimateDayS([member, member], [])).toBe(600)
  })
})

describe('workout time left', () => {
  const kind = 'working' as const
  const open = (durationS: number | null) => ({ completedAt: null, durationS, kind })
  const done = { completedAt: '2026-12-21T10:00:00.000Z', durationS: null, kind }
  const slot = (exerciseId: string) => ({ exerciseId, restS: null, supersetGroup: null })

  it('counts a lifting set as 45 s and its rest', () => {
    expect(
      estimateRemainingS([{ slot: slot(BENCH), sets: [done, open(null), open(null)] }], []),
    ).toBe(2 * (45 + 180))
  })

  it('counts a short rest after a warm-up', () => {
    const warmUp = { ...open(null), kind: 'warmup' as const }
    const sets = [warmUp, warmUp, open(null)]
    expect(estimateRemainingS([{ slot: slot(BENCH), sets }], [])).toBe(3 * 45 + 2 * 60 + 180)
    // In a superset they are no rounds of it.
    const member = { ...slot(BENCH), supersetGroup: 0 }
    const superset = [
      { slot: member, sets },
      { slot: member, sets: [open(null)] },
    ]
    expect(estimateRemainingS(superset, [])).toBe(4 * 45 + 2 * 60 + 180)
  })

  it("counts a hold's and a cardio bout's own time, cardio with no rest", () => {
    expect(
      estimateRemainingS(
        [
          { slot: slot(PLANK), sets: [open(90), open(60)] },
          { slot: slot(CLIMBER), sets: [open(30 * 60)] },
        ],
        [],
      ),
    ).toBe(90 + 60 + 2 * 60 + 30 * 60)
  })

  it('takes the first time for a timed set without one', () => {
    expect(
      estimateRemainingS(
        [
          { slot: slot(PLANK), sets: [open(0)] },
          { slot: slot(CLIMBER), sets: [open(null)] },
        ],
        [],
      ),
    ).toBe(30 + 60 + 20 * 60)
  })

  it('is zero once every set is done', () => {
    expect(estimateRemainingS([{ slot: slot(PLANK), sets: [done] }], [])).toBe(0)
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
