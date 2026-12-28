import { describe, expect, it } from 'vitest'

import { localDateSchema } from '../schemas/row.ts'
import type { Workout, WorkoutSet } from '../schemas/workout.ts'
import {
  averageFullWeeks,
  doneOn,
  estimateDurationS,
  lastOfPlanDay,
  summarizeWeek,
  totalWorkouts,
  weekDates,
  weeklyVolume,
} from './week.ts'
import type { WorkoutSummaryEntry } from './workout-summary.ts'

const date = (text: string) => localDateSchema.parse(text)
const PUSH = '01960000-0000-7000-8000-0000000000d1'
const PULL = '01960000-0000-7000-8000-0000000000d2'

function entry(
  n: number,
  localDate: string,
  planDayId: string | null,
  setsDone: number,
  volumeKg: number,
): WorkoutSummaryEntry {
  const workout: Workout = {
    id: `01960000-0000-7000-8000-00000000000${String(n)}`,
    userId: null,
    createdAt: `${localDate}T10:00:00.000Z`,
    updatedAt: `${localDate}T10:00:00.000Z`,
    deletedAt: null,
    startedAt: `${localDate}T10:00:00.000Z`,
    endedAt: `${localDate}T11:00:00.000Z`,
    planDayId,
    localDate: date(localDate),
    note: null,
    restStartedAt: null,
    restEndsAt: null,
  }
  return {
    workout,
    summary: { durationS: 3600, volumeKg, setsDone, recordCount: 0, cutShort: null, exercises: [] },
  }
}

describe('weekDates', () => {
  it('runs Monday to Sunday around a midweek day', () => {
    expect(weekDates(date('2026-11-18'))).toEqual([
      '2026-11-16',
      '2026-11-17',
      '2026-11-18',
      '2026-11-19',
      '2026-11-20',
      '2026-11-21',
      '2026-11-22',
    ])
  })

  it('keeps a Monday first and a Sunday last', () => {
    expect(weekDates(date('2026-11-16'))[0]).toBe('2026-11-16')
    expect(weekDates(date('2026-11-22'))[6]).toBe('2026-11-22')
  })

  it('crosses a month, a year and a leap day', () => {
    expect(weekDates(date('2027-01-01'))[0]).toBe('2026-12-28')
    expect(weekDates(date('2028-03-01'))).toContain('2028-02-29')
  })
})

describe('summarizeWeek', () => {
  const entries = [
    entry(4, '2026-11-18', PUSH, 12, 3000),
    entry(3, '2026-11-18', null, 4, 500),
    entry(2, '2026-11-16', PULL, 10, 2500),
    entry(1, '2026-11-15', PUSH, 12, 2400),
  ]

  it('adds up the workouts of the week and leaves out the Sunday before', () => {
    expect(summarizeWeek(entries, date('2026-11-19'))).toMatchObject({
      workouts: 3,
      setsDone: 26,
      volumeKg: 6000,
    })
  })

  it('lists a day trained twice once', () => {
    expect(summarizeWeek(entries, date('2026-11-19')).trained).toEqual(['2026-11-16', '2026-11-18'])
  })

  it('is empty for a week without workouts', () => {
    expect(summarizeWeek(entries, date('2026-11-25'))).toMatchObject({
      trained: [],
      workouts: 0,
      setsDone: 0,
      volumeKg: 0,
    })
  })
})

describe('totalWorkouts', () => {
  it('adds up workouts, sets and volume, and is zero for none', () => {
    const entries = [entry(1, '2026-11-15', PUSH, 12, 2400), entry(2, '2026-11-16', null, 4, 500)]
    expect(totalWorkouts(entries)).toEqual({ workouts: 2, setsDone: 16, volumeKg: 2900 })
    expect(totalWorkouts([])).toEqual({ workouts: 0, setsDone: 0, volumeKg: 0 })
  })
})

describe('lastOfPlanDay', () => {
  const entries = [entry(1, '2026-11-15', PUSH, 12, 2400), entry(4, '2026-11-18', PUSH, 12, 3000)]

  it('finds the latest workout of the day whatever the order', () => {
    expect(lastOfPlanDay(entries, PUSH)?.summary.volumeKg).toBe(3000)
  })

  it('looks past a workout cut short', () => {
    const short = entry(5, '2026-11-20', PUSH, 1, 200)
    short.summary.cutShort = { done: 1, total: 15 }
    expect(lastOfPlanDay([short, ...entries], PUSH)?.summary.volumeKg).toBe(3000)
  })

  it('is null for a day never done', () => {
    expect(lastOfPlanDay(entries, PULL)).toBeNull()
  })
})

describe('doneOn', () => {
  const today = date('2026-11-18')
  const cutShort = (from: WorkoutSummaryEntry): WorkoutSummaryEntry => ({
    ...from,
    summary: { ...from.summary, cutShort: { done: 1, total: 6 } },
  })

  it('takes the latest workout of the day', () => {
    const morning = entry(1, '2026-11-18', PUSH, 12, 3000)
    const evening = entry(2, '2026-11-18', null, 4, 500)
    evening.workout.startedAt = '2026-11-18T18:00:00.000Z'
    expect(doneOn([morning, evening], today)).toBe(evening)
  })

  it('looks past a workout cut short', () => {
    const full = entry(1, '2026-11-18', PUSH, 12, 3000)
    const short = cutShort(entry(2, '2026-11-18', PULL, 1, 100))
    expect(doneOn([short, full], today)).toBe(full)
    expect(doneOn([short], today)).toBeNull()
  })

  it('is null when the last workout was on another day', () => {
    expect(doneOn([entry(1, '2026-11-17', PUSH, 12, 3000)], today)).toBeNull()
  })
})

describe('estimateDurationS', () => {
  it('counts each set and the rest after it', () => {
    expect(
      estimateDurationS([
        { sets: 3, restS: 180, supersetGroup: null },
        { sets: 3, restS: 90, supersetGroup: null },
      ]),
    ).toBe(3 * (45 + 180) + 3 * (45 + 90))
  })

  it('rests once after each round of a superset, for its longest rest', () => {
    expect(
      estimateDurationS([
        { sets: 3, restS: 90, supersetGroup: 0 },
        { sets: 3, restS: 120, supersetGroup: 0 },
        { sets: 2, restS: 60, supersetGroup: null },
      ]),
    ).toBe(6 * 45 + 3 * 120 + 2 * (45 + 60))
  })

  it('counts as many rounds as the member with the most sets', () => {
    expect(
      estimateDurationS([
        { sets: 4, restS: 90, supersetGroup: 1 },
        { sets: 2, restS: 90, supersetGroup: 1 },
      ]),
    ).toBe(6 * 45 + 4 * 90)
  })

  it('treats a group with one member as standalone', () => {
    expect(estimateDurationS([{ sets: 3, restS: 90, supersetGroup: 2 }])).toBe(3 * (45 + 90))
  })

  it("takes a set's own time when it has one", () => {
    expect(
      estimateDurationS([
        { sets: 1, restS: 0, supersetGroup: null, workS: 1200 },
        { sets: 3, restS: 60, supersetGroup: null, workS: 30 },
      ]),
    ).toBe(1200 + 3 * (30 + 60))
  })

  it('is zero for a day without exercises', () => {
    expect(estimateDurationS([])).toBe(0)
  })
})

describe('weeklyVolume', () => {
  const BENCH = '01960000-0000-7000-8000-0000000000e1'
  const BURPEE = '01960000-0000-7000-8000-0000000000e2'
  const row = { userId: null, createdAt: '', updatedAt: '', deletedAt: null }
  function workout(id: string, localDate: string, deletedAt: string | null = null): Workout {
    return {
      ...row,
      deletedAt,
      id,
      startedAt: `${localDate}T10:00:00.000Z`,
      endedAt: null,
      planDayId: null,
      localDate: date(localDate),
      note: null,
      restStartedAt: null,
      restEndsAt: null,
    }
  }
  let next = 0
  function set(workoutId: string, fields: Partial<WorkoutSet> = {}): WorkoutSet {
    next += 1
    return {
      ...row,
      id: String(next),
      workoutExerciseId: 'slot',
      workoutId,
      exerciseId: BENCH,
      position: next,
      kind: 'working',
      weightKg: 50,
      reps: 10,
      rpe: null,
      durationS: null,
      distanceM: null,
      level: null,
      energyKcal: null,
      avgHeartRateBpm: null,
      inclinePct: null,
      floors: null,
      completedAt: '2026-11-01T10:00:00.000Z',
      ...fields,
    }
  }
  const load = { isBodyweight: () => false, isCardio: () => false, bodyWeightKg: null }
  // Today is Wednesday 2026-11-25; its week runs from 11-23 to 11-29.
  const today = date('2026-11-25')
  const workouts = [
    workout('now', '2026-11-24'),
    workout('last', '2026-11-16'),
    workout('sunday', '2026-11-22'),
    workout('gone', '2026-11-17', '2026-11-18T00:00:00.000Z'),
    workout('old', '2026-09-01'),
  ]
  const sets = [
    set('now'),
    set('now', { exerciseId: BURPEE, weightKg: 0 }),
    set('now', { kind: 'warmup' }),
    set('now', { completedAt: null }),
    set('now', { deletedAt: '2026-11-24T11:00:00.000Z' }),
    set('last'),
    set('sunday', { weightKg: 60 }),
    set('gone'),
    set('old'),
  ]
  const weeks = weeklyVolume({ workouts, sets, load, today })

  it('gives twelve Monday-to-Sunday weeks ending with the week in progress', () => {
    expect(weeks).toHaveLength(12)
    expect(weeks.at(-1)).toMatchObject({ from: '2026-11-23', to: '2026-11-29' })
    expect(weeks[0]).toMatchObject({ from: '2026-09-07', to: '2026-09-13' })
  })

  it('counts a week in progress, including an exercise without a muscle group', () => {
    expect(weeks.at(-1)).toMatchObject({ sets: 2, volumeKg: 500 })
  })

  it('puts a Sunday workout in its own week and skips deleted workouts', () => {
    expect(weeks.at(-2)).toMatchObject({ from: '2026-11-16', sets: 2, volumeKg: 1100 })
  })

  it('marks the weeks before the first counted set, not later empty ones', () => {
    // The workout of 09-01 is older than the twelve weeks shown.
    expect(weeks.some(({ beforeFirst }) => beforeFirst)).toBe(false)
    const recent = weeklyVolume({ workouts, sets: sets.slice(0, -1), load, today })
    expect(recent.map(({ beforeFirst }) => beforeFirst)).toEqual(
      recent.map((_, index) => index < 10),
    )
    const none = weeklyVolume({ workouts, sets: [], load, today })
    expect(none.every(({ beforeFirst }) => beforeFirst)).toBe(true)
  })

  it('keeps a week with no workout as zero', () => {
    expect(weeks.at(-3)).toMatchObject({ sets: 0, volumeKg: 0 })
  })

  it('averages the full weeks since the first workout, without the week in progress', () => {
    // One full week has a workout: nothing to compare it with.
    expect(averageFullWeeks(weeks, ({ sets }) => sets)).toBeNull()
    const sparse = weeks.map((week, index) => (index === 8 ? { ...week, sets: 4 } : week))
    expect(averageFullWeeks(sparse, ({ sets }) => sets)?.value).toBe(2)
    expect(averageFullWeeks(weeks.slice(-1), ({ sets }) => sets)).toBeNull()
  })

  it.each([
    [0, null],
    [1, null],
    [3, { value: 10, weeks: 3 }],
    [8, { value: 10, weeks: 8 }],
    [11, { value: 10, weeks: 8 }],
  ])('says how many of %i full weeks it averaged', (full, expected) => {
    const trained = weeks.map((week, index) => ({
      ...week,
      sets: index >= weeks.length - 1 - full ? 10 : 0,
    }))
    expect(averageFullWeeks(trained, ({ sets }) => sets)).toEqual(expected)
  })
})
