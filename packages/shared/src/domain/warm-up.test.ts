import { describe, expect, it } from 'vitest'

import { domainConfig } from '../config.ts'
import { fromKg, toKg } from './weight-unit.ts'
import { numberSets, warmUpOffer, warmUpRamp, warmUpRestS, type WarmUpSlot } from './warm-up.ts'

function ramp(
  workingKg: number,
  options: Partial<Omit<Parameters<typeof warmUpRamp>[0], 'workingKg'>> = {},
): [number, number][] {
  const barbell = (options.equipment ?? 'barbell') === 'barbell'
  const bar = barbell ? domainConfig.bars.standard[options.unit ?? 'kg'] : 0
  const input = { equipment: 'barbell', unit: 'kg', step: 2.5, bar, muscleWarm: false, ...options }
  return warmUpRamp({ workingKg, ...input } as Parameters<typeof warmUpRamp>[0]).map(
    ({ weightKg, reps }) => [fromKg(weightKg, options.unit ?? 'kg'), reps],
  )
}

describe('warmUpRamp', () => {
  it('climbs in three sets to a heavy weight', () => {
    expect(ramp(100)).toEqual([
      [40, 8],
      [60, 5],
      [80, 3],
    ])
  })

  it('rounds down to the step, also from a weight off the grid', () => {
    expect(ramp(62.5)).toEqual([
      [25, 8],
      [37.5, 5],
      [50, 3],
    ])
    expect(ramp(23, { equipment: 'dumbbell', step: 2 })).toEqual([
      [10, 8],
      [16, 5],
    ])
  })

  it('starts a barbell at the empty bar, never twice', () => {
    expect(ramp(40)).toEqual([
      [20, 8],
      [30, 5],
    ])
    expect(ramp(25)).toEqual([[20, 8]])
    expect(ramp(20)).toEqual([])
  })

  it("starts at the exercise's own bar", () => {
    // A 25 kg trap bar: 40% of 60 kg would be lighter than the bar.
    expect(ramp(60, { bar: 25 })[0]).toEqual([25, 8])
    expect(ramp(25, { bar: 10 })).toEqual([
      [12.5, 8],
      [17.5, 5],
    ])
  })

  it('needs one set for a light weight and none below it', () => {
    expect(ramp(12, { equipment: 'dumbbell', step: 2 })).toEqual([[6, 8]])
    expect(ramp(8, { equipment: 'dumbbell', step: 2 })).toEqual([])
  })

  it('works in pounds, on the pound step and the 45 lb bar', () => {
    expect(ramp(toKg(225, 'lb'), { unit: 'lb', step: 5 })).toEqual([
      [90, 8],
      [135, 5],
      [180, 3],
    ])
    expect(ramp(toKg(65, 'lb'), { unit: 'lb', step: 5 })).toEqual([[45, 8]])
  })

  it('stays under a working weight smaller than one step', () => {
    expect(ramp(12, { equipment: 'machine', step: 15 })).toEqual([])
  })

  it('takes one heavier set for a warm muscle, none when light', () => {
    expect(ramp(100, { muscleWarm: true })).toEqual([[80, 3]])
    expect(ramp(30, { muscleWarm: true, equipment: 'dumbbell', step: 2 })).toEqual([[22, 5]])
    expect(ramp(12, { muscleWarm: true, equipment: 'cable' })).toEqual([])
  })

  it('warms up a loaded bodyweight exercise without the load', () => {
    expect(ramp(20, { equipment: 'bodyweight' })).toEqual([[0, 5]])
    expect(ramp(20, { equipment: 'bodyweight', muscleWarm: true })).toEqual([])
  })
})

describe('warmUpOffer', () => {
  const slot = (id: string, changes: Partial<WarmUpSlot['exercise']> = {}, done = 0) => ({
    exercise: { id, muscle: 'chest' as const, equipment: 'barbell' as const, ...changes },
    sets: [0, 1, 2].map((n) => ({
      kind: 'working' as const,
      weightKg: 100,
      completedAt: n < done ? '2026-12-22T10:00:00.000Z' : null,
    })),
  })
  const count = (slots: WarmUpSlot[], index: number) =>
    warmUpOffer({ slots, index, unit: 'kg', step: 2.5, bar: 20 }).length

  it('offers fewer sets for a second exercise of the same muscle', () => {
    const slots = [slot('bench'), slot('incline'), slot('row', { muscle: 'back' })]
    expect(slots.map((_, index) => count(slots, index))).toEqual([3, 1, 3])
  })

  it('counts a later exercise as earlier once it has a completed set', () => {
    expect(count([slot('bench'), slot('incline', {}, 1)], 0)).toBe(1)
  })

  it('does not count cardio or an exercise without sets as a warm-up', () => {
    const treadmill = slot('treadmill', { muscle: 'quads', logType: 'cardio' })
    const empty = { ...slot('press', { muscle: 'quads' }), sets: [] }
    expect(count([treadmill, empty, slot('squat', { muscle: 'quads' })], 2)).toBe(3)
  })

  it('offers none for a second slot of the same exercise', () => {
    expect(count([slot('bench'), slot('bench')], 0)).toBe(3)
    expect(count([slot('bench'), slot('bench')], 1)).toBe(0)
  })

  it('offers none once started, warmed up, without a weight, or timed', () => {
    const bench = slot('bench')
    const [first, ...rest] = bench.sets
    if (first === undefined) throw new Error('No set')
    expect(count([slot('bench', {}, 1)], 0)).toBe(0)
    expect(count([{ ...bench, sets: [{ ...first, kind: 'warmup' }, ...rest] }], 0)).toBe(0)
    expect(count([{ ...bench, sets: [{ ...first, weightKg: 0 }] }], 0)).toBe(0)
    expect(count([slot('plank', { logType: 'duration' })], 0)).toBe(0)
    expect(count([bench], 1)).toBe(0)
  })
})

describe('warmUpRestS', () => {
  it('shortens a long rest and leaves a shorter one', () => {
    expect(warmUpRestS(180)).toBe(domainConfig.warmUp.restS)
    expect(warmUpRestS(30)).toBe(30)
    expect(warmUpRestS(0)).toBe(0)
  })
})

describe('numberSets', () => {
  it('numbers warm-ups apart from the other sets', () => {
    const kinds = ['warmup', 'warmup', 'working', 'drop'] as const
    expect(
      numberSets(kinds.map((kind) => ({ kind }))).map(({ warmUp, n, of }) => [warmUp, n, of]),
    ).toEqual([
      [true, 1, 2],
      [true, 2, 2],
      [false, 1, 2],
      [false, 2, 2],
    ])
  })
})
