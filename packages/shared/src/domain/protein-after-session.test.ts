import { describe, expect, it } from 'vitest'

import { proteinAfterSession } from './protein-after-session.ts'

// Config: 12 working sets, from 18:00 (3 hours before the 21:00 end of the
// protein window), a gap above 25% of the target.
const working = (count: number) =>
  Array.from({ length: count }, () => ({ kind: 'working' as const }))
const warmups = (count: number) =>
  Array.from({ length: count }, () => ({ kind: 'warmup' as const }))

describe('proteinAfterSession', () => {
  it('names the gap on a training day in the evening', () => {
    expect(proteinAfterSession({ sets: working(16), eatenG: 95, targetG: 140, hour: 19 })).toEqual({
      gapG: 45,
      workingSets: 16,
    })
  })

  it('counts drop and failure sets but not warm-ups', () => {
    const sets = [...working(10), { kind: 'drop' as const }, { kind: 'failure' as const }]
    expect(proteinAfterSession({ sets, eatenG: 60, targetG: 140, hour: 19 })).toEqual({
      gapG: 80,
      workingSets: 12,
    })
    expect(
      proteinAfterSession({
        sets: [...working(11), ...warmups(4)],
        eatenG: 60,
        targetG: 140,
        hour: 19,
      }),
    ).toBeNull()
  })

  it('stays quiet on a rest day', () => {
    expect(proteinAfterSession({ sets: [], eatenG: 40, targetG: 140, hour: 20 })).toBeNull()
  })

  it('stays quiet once the gap is small or closed', () => {
    // 25% of 140 g is 35 g: a gap of exactly that is not above it.
    expect(
      proteinAfterSession({ sets: working(16), eatenG: 105, targetG: 140, hour: 20 }),
    ).toBeNull()
    expect(
      proteinAfterSession({ sets: working(16), eatenG: 150, targetG: 140, hour: 20 }),
    ).toBeNull()
  })

  it('waits until the evening', () => {
    expect(
      proteinAfterSession({ sets: working(16), eatenG: 20, targetG: 140, hour: 17.9 }),
    ).toBeNull()
    expect(proteinAfterSession({ sets: working(16), eatenG: 20, targetG: 140, hour: 18 })).toEqual({
      gapG: 120,
      workingSets: 16,
    })
  })

  it('keeps reminding after the window closes, until midnight', () => {
    expect(
      proteinAfterSession({ sets: working(16), eatenG: 60, targetG: 140, hour: 23.5 }),
    ).toEqual({
      gapG: 80,
      workingSets: 16,
    })
  })
})
