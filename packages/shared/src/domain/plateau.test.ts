import { describe, expect, it } from 'vitest'

import { type LocalDate, localDateSchema } from '../schemas/row.ts'
import type { WorkoutExercise, WorkoutSet } from '../schemas/workout.ts'
import { type MuscleVolume, muscleVolume, type TrainedMuscle } from './muscle-volume.ts'
import type { LighterDays } from './lighter-week.ts'
import {
  hasAddedLoad,
  latestSlots,
  plateauAdvice,
  plateauOf as plateauOfDays,
  plateauSpan,
  type SlotPerformance,
} from './plateau.ts'
import type { StrengthPoint } from './workout-summary.ts'

const date = (text: string) => localDateSchema.parse(text)
const today = date('2026-12-02')

let nextId = 0
const id = () => {
  nextId += 1
  return `01960000-0000-7000-8000-${String(nextId).padStart(12, '0')}`
}

function set(fields: Partial<WorkoutSet> & Pick<WorkoutSet, 'weightKg' | 'reps'>): WorkoutSet {
  return {
    userId: null,
    createdAt: '2026-11-02T10:00:00.000Z',
    updatedAt: '2026-11-02T10:00:00.000Z',
    deletedAt: null,
    id: id(),
    workoutExerciseId: 'slot',
    workoutId: 'workout',
    exerciseId: 'bench',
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

function point(localDate: string, value: number): StrengthPoint {
  return {
    workoutId: id(),
    localDate: date(localDate),
    set: set({ weightKg: 60, reps: 8 }),
    value,
    record: false,
  }
}

// Best on 11-04, then three lower workouts up to 11-30.
const flat = [
  point('2026-10-28', 70),
  point('2026-11-04', 75),
  point('2026-11-11', 74),
  point('2026-11-18', 75),
  point('2026-11-30', 73),
]

// Every trained day has a point, unless a test says otherwise.
const plateauOf = (
  points: readonly StrengthPoint[],
  on: typeof today,
  lighterWeeks: readonly LighterDays[] = [],
) => plateauOfDays(points, on, points.map(({ localDate }) => localDate).toReversed(), lighterWeeks)

describe('plateauOf', () => {
  it('finds a best at least three weeks old with three workouts after it', () => {
    expect(plateauOf(flat, today)).toEqual({
      best: flat[1],
      flatSince: flat[1]?.localDate,
      days: 28,
      workoutsSince: 3,
    })
  })

  it('is null while the lift is rising', () => {
    const rising = [...flat.slice(0, 4), point('2026-11-30', 76)]
    expect(plateauOf(rising, today)).toBeNull()
  })

  it('is null with too few workouts after the best', () => {
    expect(plateauOf(flat.slice(0, 4), date('2026-11-26'))).toBeNull()
  })

  it('is null when the best is under three weeks old', () => {
    const recent = [point('2026-11-12', 75), ...flat.slice(2)]
    expect(plateauOf(recent, today)).toBeNull()
  })

  it('holds from exactly three weeks after the best', () => {
    const edge = [
      point('2026-11-11', 75),
      point('2026-11-18', 74),
      point('2026-11-25', 74),
      point('2026-11-30', 73),
    ]
    expect(plateauOf(edge, date('2026-12-01'))).toBeNull()
    expect(plateauOf(edge, today)).toMatchObject({ days: 21, workoutsSince: 3 })
  })

  it('holds for a lift trained exactly two weeks ago, not a day later', () => {
    // The latest workout is on 11-30.
    expect(plateauOf(flat, date('2026-12-14'))).toMatchObject({ workoutsSince: 3 })
    expect(plateauOf(flat, date('2026-12-15'))).toBeNull()
  })

  it('does not count equalling the best as a new best', () => {
    // 11-18 equals the 11-04 best of 75, so the best stays the first one.
    expect(plateauOf(flat, today)?.best).toBe(flat[1])
  })

  describe('after a break', () => {
    // Best on 09-01, 28 days off, back on 09-29: the strength should be back
    // 14 days later, on 10-13, and three flat weeks end on 11-03.
    const back = [
      '2026-09-29',
      '2026-10-06',
      '2026-10-13',
      '2026-10-20',
      '2026-10-27',
      '2026-11-03',
    ]
    const returned = [point('2026-09-01', 75), ...back.map((day) => point(day, 70))]

    it('does not read the return as a plateau', () => {
      expect(plateauOf(returned.slice(0, 5), date('2026-10-20'))).toBeNull()
      expect(plateauOf(returned, date('2026-11-02'))).toBeNull()
    })

    it('holds once the lift stays flat after the strength should be back', () => {
      const plateau = plateauOf(returned, date('2026-11-03'))
      expect(plateau).toEqual({
        best: returned[0],
        flatSince: '2026-10-13',
        days: 21,
        workoutsSince: 6,
      })
    })

    it('counts a day trained without a strength point as training', () => {
      const days = [...returned.map(({ localDate }) => localDate), date('2026-09-15')].toSorted(
        (a, b) => b.localeCompare(a),
      )
      expect(plateauOfDays(returned, date('2026-10-20'), days, [])).toMatchObject({
        flatSince: '2026-09-01',
      })
    })

    it('still judges a lift that is only trained every three weeks', () => {
      const rare = ['2026-08-25', '2026-09-15', '2026-10-06', '2026-10-27', '2026-11-17']
      const points = rare.map((day, index) => point(day, index === 0 ? 75 : 70))
      expect(plateauOf(points, date('2026-11-20'))).toMatchObject({ workoutsSince: 4 })
    })
  })

  describe('with a lighter week', () => {
    const week = { startsOn: date('2026-12-02'), endsOn: date('2026-12-08'), deletedAt: null }
    const after = ['2026-12-04', '2026-12-11', '2026-12-18', '2026-12-29']
    const points = [...flat, ...after.map((day) => point(day, 74))]

    it('is quiet from the tap until three full weeks after it', () => {
      expect(plateauOf(flat, today)).not.toBeNull()
      expect(plateauOf(flat, today, [week])).toBeNull()
      expect(plateauOf(points.slice(0, 6), date('2026-12-08'), [week])).toBeNull()
      expect(plateauOf(points, date('2026-12-29'), [week])).toBeNull()
    })

    it('holds again when the lift is still flat, without counting the lighter workouts', () => {
      expect(plateauOf(points, date('2026-12-30'), [week])).toMatchObject({
        best: flat[1],
        flatSince: '2026-12-09',
        days: 21,
      })
      // Only two full workouts since the week.
      const fewer = points.filter(({ localDate }) => localDate !== '2026-12-18')
      expect(plateauOf(fewer, date('2026-12-30'), [week])).toBeNull()
    })

    it('ignores a week taken back and one before the best', () => {
      expect(plateauOf(flat, today, [{ ...week, deletedAt: '2026-12-02T10:00:00.000Z' }])).toEqual(
        plateauOf(flat, today),
      )
      const old = { startsOn: date('2026-10-20'), endsOn: date('2026-10-26'), deletedAt: null }
      expect(plateauOf(flat, today, [old])).toEqual(plateauOf(flat, today))
    })
  })

  it('is null without points', () => {
    expect(plateauOf([], today)).toBeNull()
  })
})

describe('plateauOf by most reps', () => {
  // A bodyweight exercise: 12 reps on 11-04, then 11, 12 and 10.
  const reps = [
    point('2026-10-28', 10),
    point('2026-11-04', 12),
    point('2026-11-11', 11),
    point('2026-11-18', 12),
    point('2026-11-30', 10),
  ]

  it('holds when the most reps have not been beaten for three weeks', () => {
    expect(plateauOf(reps, today)).toMatchObject({ best: reps[1], days: 28, workoutsSince: 3 })
  })

  it('is null once one more rep is done', () => {
    expect(plateauOf([...reps.slice(0, 4), point('2026-11-30', 13)], today)).toBeNull()
  })
})

describe('hasAddedLoad', () => {
  const workouts = [
    { id: 'early', localDate: date('2026-11-04'), deletedAt: null },
    { id: 'late', localDate: date('2026-11-18'), deletedAt: null },
  ]
  const pullUp = (workoutId: string, weightKg: number, fields: Partial<WorkoutSet> = {}) =>
    set({ exerciseId: 'pull-up', workoutId, weightKg, reps: 8, ...fields })
  const check = (sets: WorkoutSet[]) =>
    hasAddedLoad({ exerciseId: 'pull-up', workouts, sets, from: date('2026-11-04') })

  it('is false for bodyweight-only sets', () => {
    expect(check([pullUp('early', 0), pullUp('late', 0)])).toBe(false)
  })

  it('is true for a loaded working set in the span', () => {
    expect(check([pullUp('early', 0), pullUp('late', 5)])).toBe(true)
  })

  it('ignores loaded sets before the span, warm-ups, unfinished and deleted sets', () => {
    expect(
      hasAddedLoad({
        exerciseId: 'pull-up',
        workouts,
        sets: [
          pullUp('early', 5),
          pullUp('late', 5, { kind: 'warmup' }),
          pullUp('late', 5, { completedAt: null }),
          pullUp('late', 5, { deletedAt: '2026-11-18T11:00:00.000Z' }),
        ],
        from: date('2026-11-05'),
      }),
    ).toBe(false)
  })
})

describe('plateauSpan', () => {
  it("runs from the day after the best to today, the plateau's days long", () => {
    const plateau = plateauOf(flat, today)
    expect(plateau).not.toBeNull()
    if (plateau === null) return
    expect(plateauSpan(plateau, today)).toEqual({ from: date('2026-11-05'), to: today })
  })
})

function volumeWith(muscle: TrainedMuscle, sets: number): Record<TrainedMuscle, MuscleVolume> {
  const volume = muscleVolume({
    workouts: [],
    sets: [],
    muscles: new Map(),
    from: today,
    to: today,
  })
  volume[muscle].sets = sets
  return volume
}

const range = { repsMin: 8, repsMax: 12 }
const earlierStuck: SlotPerformance = {
  range,
  sets: [set({ kind: 'warmup', weightKg: 40, reps: 12 }), set({ weightKg: 60, reps: 8 })],
}
const stuck: SlotPerformance[] = [
  { range, sets: [set({ weightKg: 60, reps: 8 }), set({ weightKg: 60, reps: 7 })] },
  earlierStuck,
]
const kg = { step: 2.5, unit: 'kg' } as const

describe('plateauAdvice', () => {
  // 21 days of volume (3 weeks) unless a test says otherwise.
  it('adds sets when the muscle is under the target zone', () => {
    expect(
      plateauAdvice({
        muscle: 'chest',
        volume: volumeWith('chest', 21),
        slots: stuck,
        days: 21,
        bodyweight: false,
        ...kg,
      }),
    ).toEqual({ kind: 'moreSets', muscle: 'chest', weeklySets: 7, addSets: 2 })
  })

  it('takes a lighter week when the muscle is over the target zone', () => {
    expect(
      plateauAdvice({
        muscle: 'chest',
        volume: volumeWith('chest', 66),
        slots: stuck,
        days: 21,
        bodyweight: false,
        ...kg,
      }),
    ).toEqual({ kind: 'lighterWeek', reason: 'high', muscle: 'chest', weeklySets: 22, share: 0.5 })
  })

  it('drops the load by a tenth, down to the step, when the reps are stuck at the bottom', () => {
    expect(
      plateauAdvice({
        muscle: 'chest',
        volume: volumeWith('chest', 36),
        slots: stuck,
        days: 21,
        bodyweight: false,
        ...kg,
      }),
    ).toEqual({ kind: 'dropLoad', repsMin: 8, workouts: 2, fromKg: 60, toKg: 52.5 })
  })

  it('rounds the lighter weight in pounds on the pound grid', () => {
    const advice = plateauAdvice({
      muscle: 'chest',
      volume: volumeWith('chest', 36),
      slots: stuck,
      days: 21,
      bodyweight: false,
      step: 5,
      unit: 'lb',
    })
    // 60 kg is 132.3 lb; 90% is 119.0 lb, down to 115 lb (52.16 kg).
    expect(advice).toMatchObject({ kind: 'dropLoad', toKg: 52.16 })
  })

  it('takes a lighter week inside the zone when the reps are not stuck', () => {
    const moving: SlotPerformance[] = [
      { range, sets: [set({ weightKg: 60, reps: 10 })] },
      earlierStuck,
    ]
    expect(
      plateauAdvice({
        muscle: 'chest',
        volume: volumeWith('chest', 36),
        slots: moving,
        days: 21,
        bodyweight: false,
        ...kg,
      }),
    ).toMatchObject({ kind: 'lighterWeek', reason: 'enough', weeklySets: 12 })
  })

  it('does not hold a workout without a plan range against its bottom', () => {
    const unplanned = stuck.map((slot) => ({ ...slot, range: null }))
    expect(
      plateauAdvice({
        muscle: 'chest',
        volume: volumeWith('chest', 36),
        slots: unplanned,
        days: 21,
        bodyweight: false,
        ...kg,
      }),
    ).toMatchObject({ kind: 'lighterWeek', reason: 'enough' })
  })

  it('needs two stuck workouts', () => {
    expect(
      plateauAdvice({
        muscle: 'chest',
        volume: volumeWith('chest', 36),
        slots: stuck.slice(0, 1),
        days: 21,
        bodyweight: false,
        ...kg,
      }),
    ).toMatchObject({ kind: 'lighterWeek', reason: 'enough' })
  })

  it('averages the sets over the whole span of a longer plateau', () => {
    // 36 sets over 42 days is 6 a week: under the target zone, although the
    // same sets over 21 days would be inside it.
    expect(
      plateauAdvice({
        muscle: 'chest',
        volume: volumeWith('chest', 36),
        slots: stuck,
        days: 42,
        bodyweight: false,
        ...kg,
      }),
    ).toEqual({ kind: 'moreSets', muscle: 'chest', weeklySets: 6, addSets: 2 })
  })

  it('treats exactly the target zone limits as inside it', () => {
    const at = (sets: number) =>
      plateauAdvice({
        muscle: 'chest',
        volume: volumeWith('chest', sets),
        slots: [],
        days: 21,
        bodyweight: false,
        ...kg,
      })
    // 10 and 20 sets a week are in the zone; 9 and 21 are not.
    expect(at(30)).toMatchObject({ kind: 'lighterWeek', reason: 'enough' })
    expect(at(60)).toMatchObject({ kind: 'lighterWeek', reason: 'enough' })
    expect(at(27)).toMatchObject({ kind: 'moreSets' })
    expect(at(63)).toMatchObject({ kind: 'lighterWeek', reason: 'high' })
  })

  it('suggests load or a harder variant for a bodyweight exercise inside the zone', () => {
    // Stuck at the bottom too, yet there is no lighter weight to drop to.
    expect(
      plateauAdvice({
        muscle: 'back',
        volume: volumeWith('back', 36),
        slots: stuck,
        days: 21,
        bodyweight: true,
        ...kg,
      }),
    ).toEqual({ kind: 'harder', muscle: 'back', weeklySets: 12 })
  })

  it('keeps the volume rules for a bodyweight exercise', () => {
    const at = (sets: number) =>
      plateauAdvice({
        muscle: 'back',
        volume: volumeWith('back', sets),
        slots: [],
        days: 21,
        bodyweight: true,
        ...kg,
      })
    expect(at(21)).toMatchObject({ kind: 'moreSets', weeklySets: 7 })
    expect(at(66)).toMatchObject({ kind: 'lighterWeek', reason: 'high' })
  })

  it('suggests a harder variant for a full-body bodyweight exercise', () => {
    expect(
      plateauAdvice({
        muscle: null,
        volume: volumeWith('back', 0),
        slots: [],
        days: 21,
        bodyweight: true,
        ...kg,
      }),
    ).toEqual({ kind: 'harder', muscle: null, weeklySets: null })
  })

  it('skips the volume rules for a full-body exercise', () => {
    expect(
      plateauAdvice({
        muscle: null,
        volume: volumeWith('chest', 0),
        slots: stuck,
        days: 21,
        bodyweight: false,
        ...kg,
      }),
    ).toMatchObject({ kind: 'dropLoad' })
  })
})

describe('latestSlots', () => {
  const at = (localDate: LocalDate, hour: number) => ({
    id: `w-${localDate}`,
    startedAt: `${localDate}T${String(hour).padStart(2, '0')}:00:00.000Z`,
    deletedAt: null,
  })
  const workouts = [
    at(date('2026-11-20'), 10),
    at(date('2026-11-27'), 10),
    at(date('2026-11-30'), 10),
  ]
  function slot(workoutId: string, fields: Partial<WorkoutExercise> = {}): WorkoutExercise {
    return {
      userId: null,
      createdAt: '2026-11-02T10:00:00.000Z',
      updatedAt: '2026-11-02T10:00:00.000Z',
      deletedAt: null,
      id: id(),
      workoutId,
      exerciseId: 'bench',
      position: 0,
      supersetGroup: null,
      note: null,
      repsMin: 8,
      repsMax: 12,
      restS: null,
      planNote: null,
      ...fields,
    }
  }

  it('lists the latest slots with completed sets, the latest first', () => {
    const old = slot('w-2026-11-20')
    const mid = slot('w-2026-11-27', { repsMin: null, repsMax: null })
    const empty = slot('w-2026-11-30')
    const sets = [
      set({ workoutExerciseId: old.id, workoutId: old.workoutId, weightKg: 60, reps: 8 }),
      set({ workoutExerciseId: mid.id, workoutId: mid.workoutId, weightKg: 62.5, reps: 6 }),
      set({
        workoutExerciseId: empty.id,
        workoutId: empty.workoutId,
        weightKg: 65,
        reps: 5,
        completedAt: null,
      }),
    ]
    const result = latestSlots({
      exerciseId: 'bench',
      workouts,
      slots: [old, mid, empty],
      sets,
      count: 2,
    })
    expect(result.map(({ range }) => range)).toEqual([null, range])
    expect(result.map(({ sets: done }) => done.map((s) => s.weightKg))).toEqual([[62.5], [60]])
  })

  it('counts a workout with two slots of the exercise once', () => {
    const old = slot('w-2026-11-20')
    const first = slot('w-2026-11-27')
    const second = slot('w-2026-11-27', { position: 2 })
    const done = (of: WorkoutExercise, weightKg: number) =>
      set({ workoutExerciseId: of.id, workoutId: of.workoutId, weightKg, reps: 8 })
    const result = latestSlots({
      exerciseId: 'bench',
      workouts,
      slots: [old, second, first],
      sets: [done(old, 60), done(second, 65), done(first, 62.5)],
      count: 2,
    })
    expect(result.map(({ sets }) => sets.map((s) => s.weightKg))).toEqual([[62.5, 65], [60]])
  })
})
