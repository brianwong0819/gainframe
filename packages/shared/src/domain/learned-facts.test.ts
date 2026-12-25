import { describe, expect, it } from 'vitest'

import { type LocalDate, localDateSchema } from '../schemas/row.ts'
import type { Workout, WorkoutExercise, WorkoutSet } from '../schemas/workout.ts'
import type { JourneyLift } from './journey.ts'
import {
  liftPace,
  type RestGap,
  restGaps,
  restHabit,
  startTime,
  trainingDays,
} from './learned-facts.ts'
import { type PlanRest } from './plan-rest.ts'
import { addDays } from './nutrition.ts'
import { loadRules } from './workout.ts'
import { summarizeHistory } from './workout-summary.ts'

const date = (text: string) => localDateSchema.parse(text)
const TZ = 'Asia/Kuala_Lumpur'
const EXERCISE = '01960000-0000-7000-8000-0000000000e1'
const row = {
  userId: null,
  createdAt: '2026-10-01T10:00:00.000Z',
  updatedAt: '2026-10-01T10:00:00.000Z',
  deletedAt: null,
}

let nextId = 0
const uuid = () => {
  nextId += 1
  return `01960000-0000-7000-8000-${String(nextId).padStart(12, '0')}`
}

const set = (fields: Partial<WorkoutSet> & Pick<WorkoutSet, 'workoutExerciseId'>): WorkoutSet => ({
  ...row,
  id: uuid(),
  workoutId: '01960000-0000-7000-8000-000000000000',
  exerciseId: '01960000-0000-7000-8000-0000000000e1',
  position: 0,
  weightKg: 60,
  reps: 10,
  kind: 'working',
  rpe: null,
  durationS: null,
  distanceM: null,
  level: null,
  energyKcal: null,
  avgHeartRateBpm: null,
  inclinePct: null,
  floors: null,
  completedAt: null,
  ...fields,
})

// One workout starting at `start` (UTC) with one slot whose working sets are
// completed `gapsS` seconds apart, after a warm-up.
function workout(
  start: string,
  gapsS: readonly number[] = [],
  slotFields: Partial<WorkoutExercise> = {},
) {
  const startedAt = new Date(start)
  const record: Workout = {
    ...row,
    id: uuid(),
    startedAt: startedAt.toISOString(),
    endedAt: new Date(startedAt.getTime() + 3_600_000).toISOString(),
    planDayId: null,
    localDate: date(start.slice(0, 10)),
    note: null,
    restStartedAt: null,
    restEndsAt: null,
  }
  const slot: WorkoutExercise = {
    ...row,
    id: uuid(),
    workoutId: record.id,
    exerciseId: EXERCISE,
    position: 0,
    supersetGroup: null,
    note: null,
    repsMin: null,
    repsMax: null,
    restS: 120,
    planNote: null,
    ...slotFields,
  }
  let time = startedAt.getTime() + 60_000
  const sets = [
    set({
      workoutExerciseId: slot.id,
      workoutId: record.id,
      kind: 'warmup',
      completedAt: new Date(time).toISOString(),
    }),
    set({
      workoutExerciseId: slot.id,
      workoutId: record.id,
      position: 1,
      completedAt: new Date((time += 90_000)).toISOString(),
    }),
    ...gapsS.map((gap, index) =>
      set({
        workoutExerciseId: slot.id,
        workoutId: record.id,
        position: index + 2,
        completedAt: new Date((time += gap * 1000)).toISOString(),
      }),
    ),
  ]
  return { workout: record, slot, sets }
}

function entries(list: readonly ReturnType<typeof workout>[]) {
  return summarizeHistory({
    workouts: list.map(({ workout }) => workout),
    slots: list.map(({ slot }) => slot),
    sets: list.flatMap(({ sets }) => sets),
    load: loadRules([]),
  })
}

describe('trainingDays', () => {
  const today = date('2026-12-23') // a Wednesday

  it('needs three full weeks since the first workout', () => {
    expect(trainingDays({ today, workoutDates: [date('2026-12-08')] })).toEqual({
      status: 'learning',
      uses: ['proteinNudge'],
      needs: { unit: 'weeks', have: 2, need: 3 },
    })
    expect(trainingDays({ today, workoutDates: [] })).toMatchObject({
      status: 'learning',
      needs: { have: 0 },
    })
  })

  it('names the weekdays trained in at least half of the last full weeks', () => {
    // Four full weeks from Monday 2026-11-23: Monday every week, Thursday in
    // two of them, Saturday once; this week's Tuesday does not count.
    const workoutDates = [
      ...[0, 7, 14, 21].map((days) => addDays(date('2026-11-23'), days)),
      date('2026-11-26'),
      date('2026-12-03'),
      date('2026-11-28'),
      date('2026-12-22'),
    ]
    expect(trainingDays({ today, workoutDates })).toEqual({
      status: 'known',
      uses: ['proteinNudge'],
      basis: { unit: 'weeks', count: 4, from: date('2026-11-23'), to: date('2026-12-20') },
      value: { weekdays: [1, 4] },
      action: null,
    })
  })

  it('looks back eight weeks at most', () => {
    const workoutDates = Array.from({ length: 20 }, (_, week) =>
      addDays(date('2026-08-10'), week * 7),
    )
    const fact = trainingDays({ today, workoutDates })
    expect(fact).toMatchObject({ basis: { count: 8, from: date('2026-10-26') } })
    expect(fact).toMatchObject({ value: { weekdays: [1] } })
  })
})

describe('startTime', () => {
  it('needs six workouts', () => {
    const list = ['01', '02', '03', '04', '05'].map((day) =>
      workout(`2026-12-${day}T10:00:00.000Z`),
    )
    expect(startTime({ entries: entries(list), timeZone: TZ })).toMatchObject({
      status: 'learning',
      needs: { unit: 'workouts', have: 5, need: 6 },
    })
  })

  it('gives the local median start and whether it is steady', () => {
    // 10:00 UTC is 18:00 in Kuala Lumpur.
    const steady = ['01T10:00', '02T10:30', '03T10:00', '04T10:00', '05T10:00', '06T13:00'].map(
      (start) => workout(`2026-12-${start}:00.000Z`),
    )
    expect(startTime({ entries: entries(steady), timeZone: TZ })).toEqual({
      status: 'known',
      uses: ['nudgeHour'],
      basis: { unit: 'workouts', count: 6, from: date('2026-12-01'), to: date('2026-12-06') },
      value: { hour: 18, minute: 0, steady: true },
      action: null,
    })
    const scattered = ['01T02', '02T04', '03T06', '04T08', '05T10', '06T12'].map((start) =>
      workout(`2026-12-${start}:00:00.000Z`),
    )
    expect(startTime({ entries: entries(scattered), timeZone: TZ })).toMatchObject({
      value: { hour: 15, minute: 0, steady: false },
    })
  })
})

const rest = (itemId: string, restS: number, planDayId = 'day-1'): PlanRest => ({
  itemId,
  planDayId,
  exerciseId: EXERCISE,
  restS,
})
const gapsOf = (list: readonly ReturnType<typeof workout>[], planRests: PlanRest[] = []) =>
  restGaps({ entries: entries(list), exerciseRestS: () => 90, planRests, timeZone: TZ })

describe('restGaps', () => {
  it('takes working sets of one slot, less the next set’s reps, and drops breaks', () => {
    const list = [workout('2026-12-01T10:00:00.000Z', [150, 900, 180])]
    expect(gapsOf(list)).toEqual([
      { localDate: date('2026-12-01'), plannedS: 120, actualS: 120, inPlan: false },
      { localDate: date('2026-12-01'), plannedS: 120, actualS: 150, inPlan: false },
    ])
  })

  it('uses the exercise’s rest when the slot has none, and skips supersets', () => {
    const own = workout('2026-12-01T10:00:00.000Z', [100], { restS: null })
    const linked = workout('2026-12-02T10:00:00.000Z', [100], { supersetGroup: 0 })
    expect(gapsOf([own, linked])).toEqual([
      { localDate: date('2026-12-01'), plannedS: 90, actualS: 70, inPlan: false },
    ])
  })

  it('reads no rest from a workout logged afterwards', () => {
    const later = workout('2026-12-01T04:00:00.000Z', [0, 0])
    later.workout.endedAt = later.workout.startedAt
    expect(gapsOf([later])).toEqual([])
  })

  it('reads no rest before a set that was added later', () => {
    expect(gapsOf([workout('2026-12-01T10:00:00.000Z', [150, 0])])).toMatchObject([
      { actualS: 120 },
    ])
  })

  it('compares with what the current plan says now, on the workout’s own day first', () => {
    const planned = workout('2026-12-01T10:00:00.000Z', [150])
    planned.workout.planDayId = 'day-2'
    const byHand = workout('2026-12-02T10:00:00.000Z', [150])
    const rests = [rest('a', 60, 'day-1'), rest('b', 180, 'day-2')]
    expect(gapsOf([planned, byHand], rests)).toMatchObject([
      { localDate: date('2026-12-02'), plannedS: 60, inPlan: true },
      { localDate: date('2026-12-01'), plannedS: 180, inPlan: true },
    ])
  })
})

describe('restHabit', () => {
  const rests = [rest('a', 120), rest('b', 60)]
  const gaps = (count: number, actualS: number, plannedS = 120, inPlan = true): RestGap[] =>
    Array.from({ length: count }, (_, index) => ({
      localDate: addDays(date('2026-11-01'), index % 10),
      plannedS,
      actualS,
      inPlan,
    }))

  it('needs twenty rests', () => {
    expect(restHabit(gaps(19, 200), rests)).toEqual({
      status: 'learning',
      uses: ['restTimer'],
      needs: { unit: 'rests', have: 19, need: 20 },
    })
  })

  it('suggests moving the rest when the habit is well off the plan', () => {
    // Only the last ten workout days count: the October rest is left out.
    const old = { localDate: date('2026-10-01'), plannedS: 120, actualS: 600, inPlan: true }
    const fact = restHabit([old, ...gaps(24, 171)], rests)
    expect(fact).toMatchObject({
      status: 'known',
      basis: { unit: 'rests', count: 24, from: date('2026-11-01'), to: date('2026-11-10') },
      value: { plannedS: 120, actualS: 171 },
      action: {
        kind: 'shiftRest',
        byS: 45,
        changes: [
          { itemId: 'a', fromS: 120, toS: 165 },
          { itemId: 'b', fromS: 60, toS: 105 },
        ],
      },
    })
  })

  it('suggests nothing for a small difference', () => {
    expect(restHabit(gaps(20, 140), rests)).toMatchObject({ action: null })
    // 25 s short is under the 30 s that a change needs.
    expect(restHabit(gaps(20, 95), rests)).toMatchObject({ action: null })
    // Thirty seconds under a planned five minutes is under a fifth of it.
    expect(restHabit(gaps(20, 260, 300), rests)).toMatchObject({ action: null })
  })

  it('shortens a rest to one step at least, since 0 means no rest', () => {
    expect(restHabit(gaps(20, 60, 120), rests)).toMatchObject({
      action: {
        byS: -60,
        changes: [
          { itemId: 'a', fromS: 120, toS: 60 },
          { itemId: 'b', fromS: 60, toS: 15 },
        ],
      },
    })
  })

  it('has nothing left to suggest once its change is in the plan', () => {
    const list = Array.from({ length: 10 }, (_, index) =>
      workout(`${addDays(date('2026-11-01'), index)}T10:00:00.000Z`, [190, 200]),
    )
    const before = [rest('a', 90)]
    const fact = restHabit(gapsOf(list, before), before)
    const action = fact.status === 'known' ? fact.action : null
    expect(action).toMatchObject({ byS: 75, changes: [{ itemId: 'a', fromS: 90, toS: 165 }] })

    const after = [rest('a', action?.changes[0]?.toS ?? 0)]
    expect(restHabit(gapsOf(list, after), after)).toMatchObject({
      value: { plannedS: 165, actualS: 165 },
      action: null,
    })
  })

  it('suggests nothing from rests outside the current plan', () => {
    expect(restHabit(gaps(24, 171, 120, false), rests)).toMatchObject({
      status: 'known',
      value: { plannedS: 120, actualS: 171 },
      action: null,
    })
    // Enough of the plan's own rests: the others no longer count.
    expect(restHabit([...gaps(20, 120), ...gaps(30, 300, 120, false)], rests)).toMatchObject({
      basis: { count: 20 },
      value: { actualS: 120 },
      action: null,
    })
  })
})

describe('liftPace', () => {
  const today = date('2026-12-21')
  const lift = (
    exerciseId: string,
    values: readonly (readonly [LocalDate, number])[],
    measure: JourneyLift['measure'] = 'e1rm',
  ): JourneyLift => ({
    exerciseId,
    measure,
    points: values.map(([localDate, value]) => ({
      workoutId: `${exerciseId}-${localDate}`,
      localDate,
      set: set({ workoutExerciseId: exerciseId }),
      value,
      record: false,
    })),
  })
  const weekly = (start: number, step: number, weeks = 6) =>
    Array.from(
      { length: weeks },
      (_, week) => [addDays(date('2026-11-09'), week * 7), start + step * week] as const,
    )

  it('needs two lifts with four workouts over four weeks', () => {
    expect(
      liftPace({
        today,
        lifts: [
          lift('bench', weekly(80, 1)),
          lift('squat', weekly(100, 1, 3)),
          lift('pull-up', weekly(8, 1), 'reps'),
        ],
      }),
    ).toEqual({ status: 'learning', uses: ['plateau'], needs: { unit: 'lifts', have: 1, need: 2 } })
  })

  it('compares lifts by their trend as a share of their level', () => {
    const fact = liftPace({
      today,
      lifts: [
        lift('bench', weekly(80, 1)),
        lift('squat', weekly(100, 2.5)),
        lift('row', weekly(60, 0)),
        // Older than twelve weeks: left out of the trend.
        lift('press', [[date('2026-08-01'), 10], ...weekly(40, 0.5)]),
      ],
    })
    if (fact.status !== 'known') throw new Error('known')
    expect(fact.value.fastest.exerciseId).toBe('squat')
    // 2.5 kg a week is about 10.9 kg a month, on a mean of 106.25 kg.
    expect(fact.value.fastest.kgPerMonth).toBeCloseTo((2.5 / 7) * 30.44)
    expect(fact.value.fastest.pctPerMonth).toBeCloseTo((((2.5 / 7) * 30.44) / 106.25) * 100)
    expect(fact.value.slowest).toEqual({ exerciseId: 'row', kgPerMonth: 0, pctPerMonth: 0 })
    expect(fact.basis).toEqual({
      unit: 'workouts',
      count: 24,
      from: date('2026-11-09'),
      to: date('2026-12-14'),
    })
  })
})
