import { type Exercise, localDateSchema, type Workout, type WorkoutSet } from '@gainframe/shared'
import { describe, expect, it } from 'vitest'

import { lifts, timedLifts } from './lifts'
import type { StrengthData } from './use-strength'

const TODAY = localDateSchema.parse('2026-12-25')
const BENCH = '00000000-0000-7000-8000-000000000001'

const base = {
  userId: null,
  deletedAt: null,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
}

const custom = (id: string, logType: Exercise['logType']): Exercise => ({
  ...base,
  id,
  nameZh: id,
  nameEn: null,
  muscle: 'core',
  secondaryMuscles: [],
  equipment: 'machine',
  logType,
  defaultRestS: 60,
  cues: null,
})

const workout = (day: number): Workout => ({
  ...base,
  id: `w${day.toString()}`,
  startedAt: `2026-12-${day.toString()}T18:00:00.000Z`,
  endedAt: `2026-12-${day.toString()}T19:00:00.000Z`,
  planDayId: null,
  localDate: localDateSchema.parse(`2026-12-${day.toString()}`),
  note: null,
  restStartedAt: null,
  restEndsAt: null,
})

const set = (day: number, exerciseId: string, values: Partial<WorkoutSet>): WorkoutSet => ({
  ...base,
  id: `${exerciseId}-${day.toString()}`,
  workoutExerciseId: `${exerciseId}-slot`,
  workoutId: `w${day.toString()}`,
  exerciseId,
  position: 0,
  kind: 'working',
  weightKg: 0,
  reps: 0,
  rpe: null,
  durationS: null,
  distanceM: null,
  level: null,
  energyKcal: null,
  avgHeartRateBpm: null,
  inclinePct: null,
  floors: null,
  completedAt: `2026-12-${day.toString()}T18:30:00.000Z`,
  ...values,
})

const data: StrengthData = {
  workouts: [workout(10), workout(17)],
  sets: [
    set(10, BENCH, { weightKg: 60, reps: 8 }),
    set(10, 'own press', { weightKg: 20, reps: 8 }),
    set(10, 'own hold', { durationS: 30 }),
    set(17, 'own hold', { durationS: 45 }),
    set(17, 'own run', { durationS: 600 }),
  ],
  slots: [],
  custom: [
    custom('own press', 'weight_reps'),
    custom('own hold', 'duration'),
    custom('own run', 'cardio'),
  ],
  muscles: new Map(),
  units: new Map(),
  steps: { kg: {}, lb: {} },
  lighterWeeks: [],
}

describe('the exercises done', () => {
  it('lists sets with reps as lifts', () => {
    expect(
      lifts(data, TODAY)
        .map(({ entry }) => entry.id)
        .toSorted(),
    ).toEqual([BENCH, 'own press'])
  })

  it('lists holds and cardio apart, the most trained first', () => {
    expect(timedLifts(data, TODAY).map(({ entry, logType }) => [entry.id, logType])).toEqual([
      ['own hold', 'duration'],
      ['own run', 'cardio'],
    ])
  })
})
