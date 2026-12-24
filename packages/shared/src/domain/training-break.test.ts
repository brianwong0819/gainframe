import { describe, expect, it } from 'vitest'

import { localDateSchema } from '../schemas/row.ts'
import type { WorkoutSet } from '../schemas/workout.ts'
import { addDays } from './nutrition.ts'
import {
  type DatedPerformance,
  easeBack,
  performancesSinceBreak,
  trainedThroughBreak,
} from './training-break.ts'

const today = localDateSchema.parse('2026-12-22')

let nextId = 0

function set(weightKg: number, reps: number, kind: WorkoutSet['kind'] = 'working'): WorkoutSet {
  nextId += 1
  return {
    userId: null,
    createdAt: '2026-11-02T10:00:00.000Z',
    updatedAt: '2026-11-02T10:00:00.000Z',
    deletedAt: null,
    id: `01960000-0000-7000-8000-${String(nextId).padStart(12, '0')}`,
    workoutExerciseId: '01960000-0000-7000-8000-0000000000c1',
    workoutId: '01960000-0000-7000-8000-0000000000a1',
    exerciseId: '01960000-0000-7000-8000-000000000001',
    position: nextId,
    kind,
    weightKg,
    reps,
    rpe: null,
    durationS: null,
    distanceM: null,
    level: null,
    energyKcal: null,
    avgHeartRateBpm: null,
    inclinePct: null,
    floors: null,
    completedAt: '2026-11-02T10:30:00.000Z',
  }
}

const ago = (days: number, ...sets: WorkoutSet[]): DatedPerformance => ({
  localDate: addDays(today, -days),
  sets,
})

const barbell = {
  today,
  range: { repsMin: 8, repsMax: 12 },
  bodyweight: false,
  step: 2.5,
  unit: 'kg',
} as const

const back = (...performances: DatedPerformance[]) => easeBack({ ...barbell, performances })

describe('easeBack', () => {
  it('starts lighter from exactly three weeks, not a day earlier', () => {
    expect(back(ago(20, set(100, 10)))).toBeNull()
    expect(back(ago(21, set(100, 10)))).toMatchObject({ days: 21, workout: 1, start: 90 })
  })

  it('cuts more after a longer break', () => {
    const start = (days: number) => back(ago(days, set(100, 10)))?.start
    expect([41, 42, 83, 84, 400].map(start)).toEqual([90, 80, 80, 70, 70])
  })

  it('scales each working set on the weight step and leaves warm-ups and reps alone', () => {
    const result = back(ago(30, set(20, 5, 'warmup'), set(60, 10), set(50, 12), set(50, 11)))
    expect(result).toMatchObject({ measure: 'weight', start: 55, target: 60 })
    expect(result?.sets.map(({ weightKg, reps }) => [weightKg, reps])).toEqual([
      [20, 5],
      [55, 10],
      [45, 12],
      [45, 11],
    ])
  })

  it('stays on the grid of the unit the exercise is shown in', () => {
    // 100 lb, less 10%, on 5 lb steps: 90 lb.
    const performances = [ago(30, set(45.36, 10))]
    const result = easeBack({ ...barbell, step: 5, unit: 'lb', performances })
    expect(result).toMatchObject({ start: 40.82, target: 45.36 })
  })

  it('repeats a weight too light to cut by a step', () => {
    expect(back(ago(30, set(10, 10)))).toMatchObject({ start: 10, target: 10 })
  })

  it('climbs in equal parts to the old weight, then is over', () => {
    const before = ago(100, set(100, 10))
    const first = ago(12, set(70, 10))
    const second = ago(9, set(77.5, 10))
    const third = ago(6, set(85, 10))
    const fourth = ago(3, set(92.5, 10))
    expect(back(first, before)).toMatchObject({ days: 88, workout: 2, start: 77.5, target: 100 })
    expect(back(second, first, before)).toMatchObject({ workout: 3, start: 85 })
    expect(back(third, second, first, before)).toMatchObject({ workout: 4, start: 92.5 })
    expect(back(fourth, third, second, first, before)).toMatchObject({
      workout: 5,
      start: 100,
      target: 100,
    })
    expect(back(ago(1, set(100, 10)), fourth, third, second, first, before)).toBeNull()
  })

  it('climbs from what was lifted, and never below it', () => {
    const before = ago(60, set(100, 10))
    expect(back(ago(3, set(90, 10)), before)).toMatchObject({ workout: 2, start: 100 })
    expect(back(ago(3, set(100, 10)), before)).toBeNull()
    expect(back(ago(3, set(105, 10)), before)).toBeNull()
  })

  it('does not climb after a set short of the reps', () => {
    const before = ago(60, set(100, 10))
    expect(back(ago(3, set(80, 10), set(80, 7)), before)).toBeNull()
    // 5 reps was the user's own number before the break, so 5 is enough.
    expect(back(ago(3, set(80, 5)), ago(60, set(100, 5)))).toMatchObject({ start: 90 })
  })

  it('waits after a missed workout and then goes on', () => {
    const before = ago(40, set(100, 10))
    const missed = ago(6, set(90, 7))
    expect(back(missed, before)).toBeNull()
    expect(back(ago(3, set(90, 8)), missed, before)).toMatchObject({ workout: 3, start: 100 })
  })

  it('reaches the old weight when the steps round down, and gives up in the end', () => {
    // 40 kg: every step is one plate, so there are five of them instead of four.
    const performances = [ago(88, set(40, 10))]
    const starts: number[] = []
    let day = today
    for (;;) {
      const next = easeBack({ ...barbell, today: day, performances })
      if (next === null) break
      starts.push(next.start)
      performances.unshift({ localDate: day, sets: next.sets })
      day = addDays(day, 3)
    }
    expect(starts).toEqual([27.5, 30, 32.5, 35, 37.5, 40])
    // The user stays at 90 kg by choice.
    const stay = [3, 6, 9].map((days) => ago(days, set(90, 10)))
    expect(back(...stay, ago(40, set(100, 10)))).toBeNull()
  })

  it('never cuts to nothing', () => {
    expect(back(ago(100, set(1, 10)))).toMatchObject({ start: 1, target: 1 })
    expect(back(ago(100, set(0, 10)))).toMatchObject({ start: 0, target: 0 })
  })

  it('keeps drop sets and warm-ups at or below the lighter sets', () => {
    const before = ago(90, set(80, 3, 'warmup'), set(100, 10), set(80, 8, 'drop'))
    expect(back(before)?.sets.map(({ weightKg }) => weightKg)).toEqual([70, 70, 55])
  })

  it('eases back after a second break, never above the last workout', () => {
    expect(back(ago(25, set(100, 12)), ago(70, set(100, 12)))).toMatchObject({ start: 90 })
    // The light first workout back was followed by another break.
    expect(back(ago(25, set(70, 10)), ago(115, set(100, 10)))).toMatchObject({
      start: 70,
      target: 100,
    })
  })

  it('leaves an exercise trained only every few weeks alone', () => {
    const rare = [28, 56, 84].map((days) => ago(days, set(100, 10)))
    expect(back(...rare)).toBeNull()
    // A gap of a longer class than the usual one is still a break.
    const longer = [50, 78, 106].map((days) => ago(days, set(100, 10)))
    expect(back(...longer)).toMatchObject({ start: 80 })
  })

  it('takes reps, not load, off a bodyweight exercise and adds them back', () => {
    const pullUp = { ...barbell, bodyweight: true }
    const before = [set(5, 10), set(5, 2), set(5, 1)]
    const first = easeBack({ ...pullUp, performances: [ago(45, ...before)] })
    expect(first).toMatchObject({ measure: 'reps', start: 8, target: 10 })
    expect(first?.sets.map(({ weightKg, reps }) => [weightKg, reps])).toEqual([
      [5, 8],
      [5, 2],
      [5, 1],
    ])
    const second = easeBack({
      ...pullUp,
      performances: [ago(3, set(5, 8), set(5, 6)), ago(48, ...before)],
    })
    expect(second).toMatchObject({ workout: 2, start: 9, target: 10 })
    // With another added load the reps do not compare.
    const lighter = [ago(3, set(0, 8)), ago(48, ...before)]
    expect(easeBack({ ...pullUp, performances: lighter })).toBeNull()
  })

  it('is null without an earlier workout or a working set', () => {
    expect(back()).toBeNull()
    expect(back(ago(30, set(20, 10, 'warmup')))).toBeNull()
  })
})

describe('performancesSinceBreak', () => {
  const kept = (...days: number[]) =>
    performancesSinceBreak(
      days.map((day) => ago(day)),
      today,
    ).length

  it('leaves out the workouts before the latest break', () => {
    expect(kept(3, 6, 40, 43)).toBe(2)
    expect(kept(30, 33)).toBe(0)
  })

  it('keeps every workout without a break, or when it is always trained rarely', () => {
    expect(kept(3, 6, 9)).toBe(3)
    expect(kept(28, 56, 84)).toBe(3)
  })
})

describe('trainedThroughBreak', () => {
  const days = (...before: number[]) => [today, ...before.map((n) => addDays(today, -n))]

  it('is true only when the exercise was trained in the gap of its slot', () => {
    expect(trainedThroughBreak(days(28, 35), days(7, 14, 21, 28, 35))).toBe(true)
    // The gap has a break in it for the exercise too.
    expect(trainedThroughBreak(days(28, 35), days(4, 28, 35))).toBe(false)
    expect(trainedThroughBreak(days(28, 35), days(28, 35))).toBe(false)
  })

  it('is false for a slot without a break, whatever came before for the exercise', () => {
    expect(trainedThroughBreak(days(7, 14), days(7, 14, 40))).toBe(false)
  })

  it('looks at a break the slot is already back from', () => {
    expect(trainedThroughBreak(days(3, 31), days(3, 10, 17, 24, 31))).toBe(true)
    expect(trainedThroughBreak(days(3, 31), days(3, 31))).toBe(false)
  })
})
