import { describe, expect, it } from 'vitest'

import type { WorkoutSet } from '../schemas/workout.ts'
import type { ProgressionSetting } from '../schemas/progression-setting.ts'
import {
  latestProgressionSetting,
  type Progression,
  progressedSets,
  progressionFor,
} from './progression.ts'

const range = { repsMin: 8, repsMax: 12 }

let nextId = 0

function set(fields: Partial<WorkoutSet> & Pick<WorkoutSet, 'weightKg' | 'reps'>): WorkoutSet {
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
    kind: 'working',
    rpe: null,
    durationS: null,
    distanceM: null,
    level: null,
    energyKcal: null,
    avgHeartRateBpm: null,
    inclinePct: null,
    floors: null,
    completedAt: '2026-11-02T10:30:00.000Z',
    ...fields,
  }
}

const barbell = { range, bodyweight: false, step: 2.5, unit: 'kg', topWorkouts: 1 } as const

describe('progressionFor', () => {
  it('adds one step when every working set reached the top of the range', () => {
    const lastTime = [
      set({ kind: 'warmup', weightKg: 20, reps: 5 }),
      set({ weightKg: 60, reps: 12 }),
      set({ weightKg: 60, reps: 12 }),
      set({ kind: 'failure', weightKg: 60, reps: 13 }),
      set({ kind: 'drop', weightKg: 40, reps: 6 }),
    ]
    expect(progressionFor({ ...barbell, performances: [lastTime] })).toEqual({
      kind: 'heavier',
      sets: 3,
      reps: 12,
      workouts: 1,
      step: 2.5,
      addedWeight: 2.5,
      unit: 'kg',
    })
  })

  it('names what is really added from a weight between two steps', () => {
    const dumbbell = { ...barbell, step: 2, performances: [[set({ weightKg: 9, reps: 12 })]] }
    const progression = progressionFor(dumbbell)
    expect(progression).toMatchObject({ kind: 'heavier', step: 2, addedWeight: 1 })
    expect(progressedSets(dumbbell.performances[0] ?? [], progression, range)).toMatchObject([
      { weightKg: 10 },
    ])
  })

  it('keeps the weight when only some sets reached the top', () => {
    const lastTime = [set({ weightKg: 60, reps: 12 }), set({ weightKg: 60, reps: 10 })]
    expect(progressionFor({ ...barbell, performances: [lastTime] })).toBeNull()
  })

  it('holds the weight, with the reason, after missing the bottom twice in a row', () => {
    const lastTime = [set({ weightKg: 60, reps: 9 }), set({ weightKg: 60, reps: 7 })]
    const before = [set({ weightKg: 60, reps: 6 })]
    expect(progressionFor({ ...barbell, performances: [lastTime, before] })).toEqual({
      kind: 'hold',
      reps: 8,
      workouts: 2,
    })
  })

  it('does not hold outside a plan, where the user set no range', () => {
    const missed = [set({ weightKg: 60, reps: 5 })]
    expect(progressionFor({ ...barbell, range: null, performances: [missed, missed] })).toBeNull()
  })

  it('takes the default range outside a plan to add weight', () => {
    const lastTime = [set({ weightKg: 60, reps: 12 })]
    expect(progressionFor({ ...barbell, range: null, performances: [lastTime] })).toMatchObject({
      kind: 'heavier',
      reps: 12,
    })
  })

  it('does not hold after one miss, or a miss before a good workout', () => {
    const missed = [set({ weightKg: 60, reps: 7 })]
    const good = [set({ weightKg: 60, reps: 9 })]
    expect(progressionFor({ ...barbell, performances: [missed] })).toBeNull()
    expect(progressionFor({ ...barbell, performances: [missed, good] })).toBeNull()
    expect(progressionFor({ ...barbell, performances: [good, missed] })).toBeNull()
  })

  it('suggests more reps instead of load for a bodyweight exercise', () => {
    const lastTime = [set({ weightKg: 0, reps: 12 }), set({ weightKg: 0, reps: 14 })]
    expect(progressionFor({ ...barbell, bodyweight: true, performances: [lastTime] })).toEqual({
      kind: 'moreReps',
      sets: 2,
      reps: 12,
      workouts: 1,
      addReps: 1,
    })
  })

  describe('with two workouts at the top required', () => {
    const twice = { ...barbell, topWorkouts: 2 }
    const top = (weightKg: number, reps = 12) => [set({ weightKg, reps }), set({ weightKg, reps })]

    it('waits after the first workout at the top and says how many are done', () => {
      const lastTime = top(60)
      const before = [set({ weightKg: 60, reps: 12 }), set({ weightKg: 60, reps: 10 })]
      expect(progressionFor({ ...twice, performances: [lastTime, before] })).toEqual({
        kind: 'building',
        sets: 2,
        reps: 12,
        done: 1,
        workouts: 2,
        then: 'heavier',
      })
    })

    it('adds weight after two workouts in a row at the top', () => {
      expect(progressionFor({ ...twice, performances: [top(60), top(60)] })).toMatchObject({
        kind: 'heavier',
        workouts: 2,
      })
    })

    it('does not count a top reached at a lighter weight', () => {
      // 57.5 kg was done twice, then 60 kg once: 60 kg needs its own second time.
      const performances = [top(60), top(57.5), top(57.5)]
      expect(progressionFor({ ...twice, performances })).toMatchObject({
        kind: 'building',
        done: 1,
      })
    })

    it('counts a heavier earlier workout', () => {
      expect(progressionFor({ ...twice, performances: [top(60), top(62.5)] })).toMatchObject({
        kind: 'heavier',
      })
    })

    it('counts reps for a bodyweight exercise, which rise after each step', () => {
      const bodyweight = { ...twice, bodyweight: true }
      // 13 reps once after two workouts of 12: 13 needs its own second time.
      const performances = [top(0, 13), top(0, 12), top(0, 12)]
      expect(progressionFor({ ...bodyweight, performances })).toMatchObject({
        kind: 'building',
        done: 1,
        then: 'moreReps',
      })
      expect(
        progressionFor({ ...bodyweight, performances: [top(0, 13), top(0, 13)] }),
      ).toMatchObject({ kind: 'moreReps', workouts: 2 })
    })
  })

  it('is null without an earlier workout or a working set', () => {
    expect(progressionFor({ ...barbell, performances: [] })).toBeNull()
    const warmUps = [set({ kind: 'warmup', weightKg: 20, reps: 12 })]
    expect(progressionFor({ ...barbell, performances: [warmUps] })).toBeNull()
  })
})

describe('progressedSets', () => {
  it('makes each working set one step heavier at the bottom of the range', () => {
    const warmUp = set({ kind: 'warmup', weightKg: 20, reps: 5 })
    const lastTime = [warmUp, set({ weightKg: 60, reps: 12 }), set({ weightKg: 62.5, reps: 12 })]
    const progression = progressionFor({ ...barbell, performances: [lastTime] })
    const today = progressedSets(lastTime, progression, range)
    expect(today.map(({ weightKg, reps }) => [weightKg, reps])).toEqual([
      [20, 5],
      [62.5, 8],
      [65, 8],
    ])
    expect(today[0]).toBe(warmUp)
  })

  it('steps on the grid of the unit the exercise is shown in', () => {
    // 45 lb stored as 20.41 kg, plus a 5 lb step: 50 lb.
    const lastTime = [set({ weightKg: 20.41, reps: 12 })]
    const progression = progressionFor({
      ...barbell,
      step: 5,
      unit: 'lb',
      performances: [lastTime],
    })
    expect(progressedSets(lastTime, progression, range)[0]?.weightKg).toBe(22.68)
  })

  it('adds reps to a bodyweight exercise and keeps its load', () => {
    const lastTime = [set({ weightKg: 5, reps: 12 })]
    const progression = progressionFor({ ...barbell, bodyweight: true, performances: [lastTime] })
    expect(progressedSets(lastTime, progression, range)[0]).toMatchObject({ weightKg: 5, reps: 13 })
  })

  it('returns last time unchanged when the weight is held, building or nothing changes', () => {
    const lastTime = [set({ weightKg: 60, reps: 7 })]
    expect(progressedSets(lastTime, { kind: 'hold', reps: 8, workouts: 2 }, range)).toEqual(
      lastTime,
    )
    const building: Progression = {
      kind: 'building',
      sets: 1,
      reps: 12,
      done: 1,
      workouts: 2,
      then: 'heavier',
    }
    expect(progressedSets(lastTime, building, range)).toEqual(lastTime)
    expect(progressedSets(lastTime, null, range)).toEqual(lastTime)
  })
})

describe('latestProgressionSetting', () => {
  const row = (fields: Partial<ProgressionSetting>): ProgressionSetting => ({
    userId: null,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    deletedAt: null,
    id: '01960000-0000-7000-8000-0000000000e1',
    enabled: true,
    topWorkouts: 2,
    ...fields,
  })

  it('is on with two workouts without a row', () => {
    expect(latestProgressionSetting([])).toEqual({ enabled: true, topWorkouts: 2 })
  })

  it('reads the most recently updated live row', () => {
    const rows = [
      row({ enabled: false, updatedAt: '2026-12-03T10:00:00.000Z' }),
      row({ topWorkouts: 3, updatedAt: '2026-12-02T10:00:00.000Z' }),
      row({
        topWorkouts: 1,
        updatedAt: '2026-12-04T10:00:00.000Z',
        deletedAt: '2026-12-04T10:00:00.000Z',
      }),
    ]
    expect(latestProgressionSetting(rows)).toEqual({ enabled: false, topWorkouts: 2 })
  })
})
