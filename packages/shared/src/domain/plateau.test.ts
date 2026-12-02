import { describe, expect, it } from 'vitest'

import { type LocalDate, localDateSchema } from '../schemas/row.ts'
import type { WorkoutExercise, WorkoutSet } from '../schemas/workout.ts'
import { type MuscleVolume, muscleVolume, type TrainedMuscle } from './muscle-volume.ts'
import { latestSlots, plateauAdvice, plateauOf, type SlotPerformance } from './plateau.ts'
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

describe('plateauOf', () => {
  it('finds a best at least three weeks old with three workouts after it', () => {
    expect(plateauOf(flat, today)).toEqual({ best: flat[1], days: 28, workoutsSince: 3 })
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

  it('is null for a lift not trained in the last two weeks', () => {
    expect(plateauOf(flat, date('2026-12-15'))).toBeNull()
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

  it('is null without points', () => {
    expect(plateauOf([], today)).toBeNull()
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
  // 21 days of volume: 3 weeks.
  it('adds sets when the muscle is under the target zone', () => {
    expect(
      plateauAdvice({ muscle: 'chest', volume: volumeWith('chest', 21), slots: stuck, ...kg }),
    ).toEqual({ kind: 'moreSets', muscle: 'chest', weeklySets: 7, addSets: 2 })
  })

  it('takes a lighter week when the muscle is over the target zone', () => {
    expect(
      plateauAdvice({ muscle: 'chest', volume: volumeWith('chest', 66), slots: stuck, ...kg }),
    ).toEqual({ kind: 'lighterWeek', reason: 'high', muscle: 'chest', weeklySets: 22, share: 0.5 })
  })

  it('drops the load by a tenth, down to the step, when the reps are stuck at the bottom', () => {
    expect(
      plateauAdvice({ muscle: 'chest', volume: volumeWith('chest', 36), slots: stuck, ...kg }),
    ).toEqual({ kind: 'dropLoad', repsMin: 8, workouts: 2, fromKg: 60, toKg: 52.5 })
  })

  it('rounds the lighter weight in pounds on the pound grid', () => {
    const advice = plateauAdvice({
      muscle: 'chest',
      volume: volumeWith('chest', 36),
      slots: stuck,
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
      plateauAdvice({ muscle: 'chest', volume: volumeWith('chest', 36), slots: moving, ...kg }),
    ).toMatchObject({ kind: 'lighterWeek', reason: 'enough', weeklySets: 12 })
  })

  it('does not hold a workout without a plan range against its bottom', () => {
    const unplanned = stuck.map((slot) => ({ ...slot, range: null }))
    expect(
      plateauAdvice({ muscle: 'chest', volume: volumeWith('chest', 36), slots: unplanned, ...kg }),
    ).toMatchObject({ kind: 'lighterWeek', reason: 'enough' })
  })

  it('needs two stuck workouts', () => {
    expect(
      plateauAdvice({
        muscle: 'chest',
        volume: volumeWith('chest', 36),
        slots: stuck.slice(0, 1),
        ...kg,
      }),
    ).toMatchObject({ kind: 'lighterWeek', reason: 'enough' })
  })

  it('skips the volume rules for a full-body exercise', () => {
    expect(
      plateauAdvice({ muscle: null, volume: volumeWith('chest', 0), slots: stuck, ...kg }),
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
})
