import { describe, expect, it } from 'vitest'

import { BUILT_IN_EXERCISES, builtInId } from '../built-in-exercises.ts'
import {
  availablePlates,
  exerciseBar,
  firstWeightKg,
  latestBarWeights,
  platesPerSide,
} from './plate-load.ts'
import { toKg } from './weight-unit.ts'

const KG = availablePlates('kg', 2.5)
const LB = availablePlates('lb', 5)
const NONE = { kg: {}, lb: {} }
const perSide = (...plates: number[]) => ({ kind: 'exact', perSide: plates })

describe('platesPerSide', () => {
  it('loads kilos with the fewest plates, larger ones first', () => {
    expect(platesPerSide(75, 20, KG)).toEqual(perSide(20, 5, 2.5))
    expect(platesPerSide(62.5, 20, KG)).toEqual(perSide(20, 1.25))
    expect(platesPerSide(80, 20, KG)).toEqual(perSide(20, 10))
    expect(platesPerSide(182.5, 20, KG)).toEqual(perSide(20, 20, 20, 20, 1.25))
  })

  it('loads pounds', () => {
    expect(platesPerSide(135, 45, LB)).toEqual(perSide(45))
    expect(platesPerSide(190, 45, LB)).toEqual(perSide(45, 25, 2.5))
  })

  it('needs no plate for the empty bar and says when a weight is below it', () => {
    expect(platesPerSide(20, 20, KG)).toEqual(perSide())
    expect(platesPerSide(17.5, 20, KG)).toEqual({ kind: 'belowBar' })
    expect(platesPerSide(0, 20, KG)).toEqual({ kind: 'belowBar' })
  })

  it('names the nearest weights around one that cannot be made', () => {
    expect(platesPerSide(61, 20, KG)).toEqual({ kind: 'between', below: 60, above: 62.5 })
    expect(platesPerSide(20.5, 20, KG)).toEqual({ kind: 'between', below: 20, above: 22.5 })
    expect(platesPerSide(132.3, 45, LB)).toEqual({ kind: 'between', below: 130, above: 135 })
    // Also from a bar that is itself off the grid.
    expect(platesPerSide(20, 7.5, KG)).toEqual(perSide(5, 1.25))
    expect(platesPerSide(20, 8, KG)).toEqual({ kind: 'between', below: 18, above: 20.5 })
  })

  it('finds a sum that taking the largest plate first would miss', () => {
    // 2 a side is 1 + 1; 1.25 first leaves 0.75.
    expect(platesPerSide(24, 20, availablePlates('kg', 2))).toEqual(perSide(1, 1))
  })

  // 1,301 weights: 3 s alone, over the 5 s default beside the other files.
  it('adds up to the weight, or brackets it, at every tenth of a kilo', { timeout: 30_000 }, () => {
    for (let tenths = 200; tenths <= 1500; tenths += 1) {
      const total = tenths / 10
      const load = platesPerSide(total, 20, KG)
      if (load.kind === 'exact') {
        expect(20 + 2 * load.perSide.reduce((sum, plate) => sum + plate, 0)).toBe(total)
      } else {
        expect(load).toMatchObject({ kind: 'between' })
        if (load.kind !== 'between') continue
        expect(load.below).toBeLessThan(total)
        expect(load.above).toBeGreaterThan(total)
        expect(load.above - load.below).toBe(2.5)
      }
    }
  })
})

describe('availablePlates', () => {
  it('adds a smaller plate only for a step the usual ones cannot make', () => {
    expect(KG).toEqual([20, 15, 10, 5, 2.5, 1.25])
    expect(LB).toEqual([45, 35, 25, 10, 5, 2.5])
    expect(availablePlates('kg', 5)).toEqual(KG)
    expect(availablePlates('kg', 1)).toEqual([20, 15, 10, 5, 2.5, 1.25, 0.5])
    expect(availablePlates('lb', 2.5)).toEqual([45, 35, 25, 10, 5, 2.5, 1.25])
  })

  it('loads every weight the stepper stops at, for steps the plates can make', () => {
    const loads = [
      ...[2.5, 5].map((step) => ({ unit: 'kg' as const, bar: 20, step })),
      { unit: 'kg' as const, bar: 7.5, step: 5 },
      ...[2.5, 5, 10].map((step) => ({ unit: 'lb' as const, bar: 45, step })),
    ]
    for (const { unit, bar, step } of loads) {
      const plates = availablePlates(unit, step)
      for (let total = Math.ceil(bar / step) * step; total <= 200; total += step) {
        expect(platesPerSide(total, bar, plates).kind, `${String(total)} ${unit}`).toBe('exact')
      }
    }
  })

  it('stops at the smallest known plate for a finer step', () => {
    expect(availablePlates('kg', 0.1).at(-1)).toBe(0.25)
  })
})

describe('exerciseBar', () => {
  const bar = (name: string, unit: 'kg' | 'lb' = 'kg', custom = NONE) => {
    const exercise = BUILT_IN_EXERCISES.find(({ nameEn }) => nameEn === name)
    if (exercise === undefined) throw new Error(`No exercise ${name}`)
    return exerciseBar(exercise.id, exercise, unit, custom)
  }

  it('knows the usual bar of an exercise', () => {
    expect(bar('Barbell bench press')).toEqual({ weight: 20 })
    expect(bar('Barbell bench press', 'lb')).toEqual({ weight: 45 })
    expect(bar('EZ-bar curl')).toEqual({ weight: 10 })
    expect(bar('Trap bar deadlift')).toEqual({ weight: 25 })
  })

  it('does not guess the bar of any Smith machine exercise', () => {
    const smith = BUILT_IN_EXERCISES.filter(({ nameEn }) => nameEn.includes('Smith'))
    expect(smith).toHaveLength(5)
    for (const { nameEn } of smith) expect(bar(nameEn)).toEqual({ weight: null })
  })

  it('has none where plates do not go on two sides', () => {
    for (const name of ['T-bar row', 'Landmine press', 'Dumbbell bench press', 'Leg press']) {
      expect(bar(name)).toBeNull()
    }
    expect(
      exerciseBar(builtInId(999), { equipment: 'barbell', logType: 'duration' }, 'kg', NONE),
    ).toBeNull()
  })

  it("uses the user's weight in the unit it was set in, zero included", () => {
    const custom = { kg: { [builtInId(1)]: 15, [builtInId(67)]: 0 }, lb: {} }
    expect(bar('Barbell bench press', 'kg', custom)).toEqual({ weight: 15 })
    expect(bar('Barbell bench press', 'lb', custom)).toEqual({ weight: 45 })
    expect(bar('Smith machine bench press', 'kg', custom)).toEqual({ weight: 0 })
  })
})

describe('firstWeightKg', () => {
  const first = (n: number, unit: 'kg' | 'lb', custom: Parameters<typeof exerciseBar>[3] = NONE) =>
    firstWeightKg(
      builtInId(n),
      { equipment: BUILT_IN_EXERCISES.find(({ id }) => id === builtInId(n))?.equipment ?? 'other' },
      unit,
      custom,
    )

  it("starts at the exercise's empty bar, in its unit", () => {
    expect(first(1, 'kg')).toBe(20)
    expect(first(1, 'lb')).toBe(toKg(45, 'lb'))
    expect(first(1, 'kg', { kg: { [builtInId(1)]: 15 }, lb: {} })).toBe(15)
  })

  it('has no weight to start at without a known bar', () => {
    const dumbbell = BUILT_IN_EXERCISES.find(({ equipment }) => equipment === 'dumbbell')
    expect(firstWeightKg(dumbbell?.id ?? '', { equipment: 'dumbbell' }, 'kg', NONE)).toBe(0)
    expect(first(67, 'kg')).toBe(0)
  })
})

describe('latestBarWeights', () => {
  it('reads the latest live row per exercise and unit', () => {
    const row = (hour: number, barWeight: number, deleted = false) => ({
      exerciseId: builtInId(1),
      weightUnit: 'kg' as const,
      barWeight,
      updatedAt: `2026-12-22T${String(hour)}:00:00.000Z`,
      deletedAt: deleted ? '2026-12-22T20:00:00.000Z' : null,
    })
    const rows = [
      row(12, 15),
      row(11, 10),
      row(13, 25, true),
      { ...row(10, 35), weightUnit: 'lb' as const },
    ]
    expect(latestBarWeights(rows)).toEqual({
      kg: { [builtInId(1)]: 15 },
      lb: { [builtInId(1)]: 35 },
    })
  })
})
