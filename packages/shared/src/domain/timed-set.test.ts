import { describe, expect, it } from 'vitest'

import { localDateSchema } from '../schemas/row.ts'
import type { Workout, WorkoutSet } from '../schemas/workout.ts'
import {
  clockDigits,
  distanceUnitFor,
  formatClock,
  fromMeters,
  nextTimedValues,
  parseCardioExtra,
  parseClock,
  stepCardioExtra,
  stepClock,
  stepDistance,
  stepLevel,
  timedHistory,
  toMeters,
} from './timed-set.ts'

let nextId = 0

function set(fields: Partial<WorkoutSet>): WorkoutSet {
  nextId += 1
  return {
    userId: null,
    createdAt: '2026-12-20T10:00:00.000Z',
    updatedAt: '2026-12-20T10:00:00.000Z',
    deletedAt: null,
    id: `01960000-0000-7000-8000-${String(nextId).padStart(12, '0')}`,
    workoutExerciseId: '01960000-0000-7000-8000-0000000000c1',
    workoutId: '01960000-0000-7000-8000-0000000000a1',
    exerciseId: '01960000-0000-7000-8000-000000000001',
    position: nextId,
    kind: 'working',
    weightKg: 0,
    reps: 0,
    rpe: null,
    durationS: 60,
    distanceM: null,
    level: null,
    energyKcal: null,
    avgHeartRateBpm: null,
    inclinePct: null,
    floors: null,
    completedAt: '2026-12-20T10:30:00.000Z',
    ...fields,
  }
}

describe('formatClock', () => {
  it('shows minutes and seconds, and hours past an hour', () => {
    expect(formatClock(5)).toBe('0:05')
    expect(formatClock(45)).toBe('0:45')
    expect(formatClock(90)).toBe('1:30')
    expect(formatClock(1200)).toBe('20:00')
    expect(formatClock(3900)).toBe('1:05:00')
  })

  it('drops fractions and never goes below zero', () => {
    expect(formatClock(59.9)).toBe('0:59')
    expect(formatClock(-5)).toBe('0:00')
  })
})

describe('parseClock', () => {
  it('fills typed digits from the right, as on a timer', () => {
    expect(parseClock('45')).toBe(45)
    expect(parseClock('130')).toBe(90)
    expect(parseClock('2000')).toBe(1200)
    expect(parseClock('10500')).toBe(3900)
  })

  it('carries seconds past 59 and reads times with colons', () => {
    expect(parseClock('90')).toBe(90)
    expect(parseClock('1:30')).toBe(90)
    expect(parseClock(' 20:00 ')).toBe(1200)
    expect(parseClock('1:05:00')).toBe(3900)
  })

  it('refuses empty, zero, too long and anything else', () => {
    for (const text of ['', '0', '00:00', '25:00:00', '1.5', 'abc', '1:2:3:4', '-30']) {
      expect(parseClock(text)).toBeNull()
    }
  })

  it('reads back what clockDigits shows', () => {
    for (const seconds of [1, 45, 60, 90, 1200, 3599, 3600, 3900, 86_400]) {
      expect(parseClock(clockDigits(seconds))).toBe(seconds)
    }
  })
})

describe('stepClock', () => {
  it('moves a hold by 5 s and cardio by a minute, on the grid', () => {
    expect(stepClock(45, 'duration', 1)).toBe(50)
    expect(stepClock(47, 'duration', -1)).toBe(45)
    expect(stepClock(1200, 'cardio', 1)).toBe(1260)
    expect(stepClock(1230, 'cardio', -1)).toBe(1200)
  })

  it('never goes below one step', () => {
    expect(stepClock(5, 'duration', -1)).toBe(5)
    expect(stepClock(60, 'cardio', -1)).toBe(60)
  })
})

describe('distance', () => {
  it('follows the exercise unit system and converts exactly', () => {
    expect(distanceUnitFor('kg')).toBe('km')
    expect(distanceUnitFor('lb')).toBe('mi')
    expect(toMeters(2.5, 'km')).toBe(2500)
    expect(toMeters(1, 'mi')).toBe(1609)
    expect(fromMeters(2500, 'km')).toBe(2.5)
    expect(fromMeters(1609, 'mi')).toBe(1)
  })

  it('steps by 0.1 and clears below the first step', () => {
    expect(stepDistance(null, 'km', 1)).toBe(100)
    expect(stepDistance(2500, 'km', 1)).toBe(2600)
    expect(stepDistance(2550, 'km', -1)).toBe(2500)
    expect(stepDistance(100, 'km', -1)).toBeNull()
    expect(stepDistance(toMeters(1, 'mi'), 'mi', 1)).toBe(toMeters(1.1, 'mi'))
  })
})

describe('stepLevel', () => {
  it('steps whole levels, clears below 1 and stops at 100', () => {
    expect(stepLevel(null, 1)).toBe(1)
    expect(stepLevel(8, 1)).toBe(9)
    expect(stepLevel(7.5, 1)).toBe(8)
    expect(stepLevel(1, -1)).toBeNull()
    expect(stepLevel(100, 1)).toBe(100)
  })
})

describe('nextTimedValues', () => {
  it('starts an exercise never done from the first hold or cardio time', () => {
    expect(nextTimedValues('duration', [], [])).toMatchObject({ durationS: 30, weightKg: 0 })
    expect(nextTimedValues('cardio', [], [])).toMatchObject({
      durationS: 1200,
      distanceM: null,
      level: null,
    })
  })

  it('takes the same set of last time, then the slot, keeping a hold load', () => {
    const last = [set({ durationS: 45, weightKg: 10 }), set({ durationS: 40, weightKg: 10 })]
    expect(nextTimedValues('duration', last, [])).toMatchObject({ durationS: 45, weightKg: 10 })
    const today = [set({ durationS: 50 }), set({ durationS: 45 }), set({ durationS: 35 })]
    expect(nextTimedValues('duration', last, today.slice(0, 1))).toMatchObject({ durationS: 40 })
    expect(nextTimedValues('duration', last, today)).toMatchObject({ durationS: 35 })
  })

  it('keeps distance and level for cardio but never the machine energy', () => {
    const last = [set({ durationS: 1200, distanceM: 2100, level: 8, energyKcal: 210 })]
    expect(nextTimedValues('cardio', last, [])).toEqual({
      kind: 'working',
      weightKg: 0,
      reps: 0,
      durationS: 1200,
      distanceM: 2100,
      level: 8,
      energyKcal: null,
      avgHeartRateBpm: null,
      inclinePct: null,
      floors: null,
    })
  })

  it('skips sets logged with weight and reps', () => {
    const last = [set({ durationS: null, weightKg: 60, reps: 8 })]
    expect(nextTimedValues('duration', last, [])).toMatchObject({ durationS: 30, weightKg: 0 })
  })
})

describe('cardio extras', () => {
  it('starts each figure from its start value and clears it below its minimum', () => {
    expect(stepCardioExtra('avgHeartRateBpm', null, 1)).toBe(120)
    expect(stepCardioExtra('avgHeartRateBpm', null, -1)).toBeNull()
    expect(stepCardioExtra('avgHeartRateBpm', 30, -1)).toBeNull()
    expect(stepCardioExtra('inclinePct', 2, 1)).toBe(2.5)
    expect(stepCardioExtra('inclinePct', 0.5, -1)).toBeNull()
    expect(stepCardioExtra('energyKcal', 200, 1)).toBe(210)
    expect(stepCardioExtra('floors', 10_000, 1)).toBe(10_000)
  })

  it('reads typed figures, clears on empty or 0 and ignores the rest', () => {
    expect(parseCardioExtra('avgHeartRateBpm', ' 142 ')).toBe(142)
    expect(parseCardioExtra('inclinePct', '7,5')).toBe(7.5)
    expect(parseCardioExtra('floors', '')).toBeNull()
    expect(parseCardioExtra('energyKcal', '0')).toBeNull()
    for (const [field, text] of [
      ['avgHeartRateBpm', '20'],
      ['avgHeartRateBpm', '142.5'],
      ['inclinePct', '41'],
      ['floors', 'abc'],
    ] as const) {
      expect(parseCardioExtra(field, text)).toBeUndefined()
    }
  })
})

describe('timedHistory', () => {
  const exerciseId = '01960000-0000-7000-8000-000000000001'
  const workout = (day: number): Workout => ({
    userId: null,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    deletedAt: null,
    id: `w${day.toString()}`,
    startedAt: `2026-12-${day.toString()}T10:00:00.000Z`,
    endedAt: null,
    planDayId: null,
    localDate: localDateSchema.parse(`2026-12-${day.toString()}`),
    note: null,
    restStartedAt: null,
    restEndsAt: null,
  })
  const workouts = [10, 11, 12, 13].map(workout)
  const held = (day: number, durationS: number) =>
    set({ workoutId: `w${day.toString()}`, exerciseId, durationS })
  const sets = [held(10, 30), held(11, 45), held(12, 45), held(13, 50)]

  it('marks a hold longer than every earlier workout, never the first', () => {
    const points = timedHistory({ exerciseId, logType: 'duration', workouts, sets })
    expect(points.map(({ workoutId, record }) => [workoutId, record])).toEqual([
      ['w10', false],
      ['w11', true],
      ['w12', false],
      ['w13', true],
    ])
  })

  it('marks no record for cardio', () => {
    const points = timedHistory({ exerciseId, logType: 'cardio', workouts, sets })
    expect(points.some(({ record }) => record)).toBe(false)
  })
})
