import { describe, expect, it } from 'vitest'

import type { Plan, PlanDay } from '../schemas/plan.ts'
import { localDateSchema } from '../schemas/row.ts'
import type { Workout, WorkoutExercise, WorkoutSet } from '../schemas/workout.ts'
import { activePlanOf, movePlanDay, nextPlanDay, planItemsFromWorkout } from './plan.ts'
import { cutShort } from './workout.ts'

const PLAN = '01960000-0000-7000-8000-0000000000f1'
const DELETED = '2026-11-03T09:00:00.000Z'

const row = {
  userId: null,
  createdAt: '2026-11-02T10:00:00.000Z',
  updatedAt: '2026-11-02T10:00:00.000Z',
  deletedAt: null,
}

function day(n: number, name: string, position: number, fields: Partial<PlanDay> = {}): PlanDay {
  return {
    ...row,
    id: `01960000-0000-7000-8000-0000000000d${String(n)}`,
    planId: PLAN,
    name,
    position,
    ...fields,
  }
}

const push = day(1, 'Push', 0)
const pull = day(2, 'Pull', 1)
const legs = day(3, 'Legs', 2)

let nextId = 0

function workout(
  planDay: PlanDay | null,
  startedAt: string,
  fields: Partial<Workout> = {},
): Workout {
  nextId += 1
  return {
    ...row,
    id: `01960000-0000-7000-8000-${String(nextId).padStart(12, '0')}`,
    startedAt,
    endedAt: new Date(Date.parse(startedAt) + 3_600_000).toISOString(),
    planDayId: planDay?.id ?? null,
    localDate: localDateSchema.parse('2026-11-02'),
    note: null,
    restStartedAt: null,
    restEndsAt: null,
    ...fields,
  }
}

const WORKOUT = '01960000-0000-7000-8000-0000000000a1'
let setId = 0
const set = (slotId: string, reps: number, fields: Partial<WorkoutSet> = {}): WorkoutSet => {
  setId += 1
  return {
    ...row,
    id: `01960000-0000-7000-8000-${String(setId).padStart(12, '0')}`,
    workoutExerciseId: slotId,
    workoutId: WORKOUT,
    exerciseId: '00000000-0000-7000-8000-000000000001',
    position: setId,
    kind: 'working',
    weightKg: 60,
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
    ...fields,
  }
}

const slotOf = (id: string, fields: Partial<WorkoutExercise> = {}): WorkoutExercise => ({
  ...row,
  id,
  workoutId: WORKOUT,
  exerciseId: '00000000-0000-7000-8000-000000000001',
  position: 0,
  supersetGroup: null,
  note: null,
  repsMin: 8,
  repsMax: 12,
  restS: null,
  planNote: null,
  ...fields,
})

describe('cutShort', () => {
  const TODO = { completedAt: null }
  // `done` of `total` sets of a slot.
  const setsOf = (slotId: string, done: number, total: number) =>
    Array.from({ length: total }, (_, n) => set(slotId, 8, n < done ? {} : TODO))
  const press = slotOf('press')
  const squat = slotOf('squat', { position: 1 })

  it('is a workout with less than half of its planned sets done', () => {
    const slots = [press, squat]
    expect(cutShort(slots, [...setsOf('press', 1, 3), ...setsOf('squat', 1, 3)])).toEqual({
      done: 2,
      total: 6,
    })
    expect(cutShort(slots, [...setsOf('press', 3, 3), ...setsOf('squat', 0, 3)])).toBeNull()
    expect(cutShort(slots, [...setsOf('press', 3, 3), ...setsOf('squat', 1, 3)])).toBeNull()
  })

  it('is a workout ended before any set', () => {
    expect(cutShort([press], setsOf('press', 0, 3))).toEqual({ done: 0, total: 3 })
  })

  it('does not count warm-ups as planned or done', () => {
    const warmUps = [set('press', 8, { kind: 'warmup' }), set('press', 8, { kind: 'warmup' })]
    expect(cutShort([press], [...warmUps, ...setsOf('press', 1, 3)])).toEqual({ done: 1, total: 3 })
    expect(cutShort([press], warmUps)).toEqual({ done: 0, total: 0 })
  })

  it('counts every member of a superset', () => {
    const members = [
      { ...press, supersetGroup: 1 },
      { ...squat, supersetGroup: 1 },
    ]
    // One round of three, and one member of the next.
    expect(cutShort(members, [...setsOf('press', 2, 4), ...setsOf('squat', 1, 4)])).toEqual({
      done: 3,
      total: 8,
    })
    expect(cutShort(members, [...setsOf('press', 2, 4), ...setsOf('squat', 2, 4)])).toBeNull()
  })

  it('leaves exercises added by hand out on both sides', () => {
    const curl = slotOf('curl', { position: 2, repsMin: null, repsMax: null })
    const slots = [press, squat, curl]
    // Half of the plan, and an added exercise not done.
    const half = [...setsOf('press', 3, 3), ...setsOf('squat', 0, 3)]
    expect(cutShort(slots, [...half, ...setsOf('curl', 0, 3)])).toBeNull()
    // One planned set, and an added exercise done in full.
    const one = [...setsOf('press', 1, 3), ...setsOf('squat', 0, 3)]
    expect(cutShort(slots, [...one, ...setsOf('curl', 5, 5)])).toEqual({ done: 1, total: 6 })
    // Started empty: nothing was planned.
    expect(cutShort([curl], setsOf('curl', 1, 5))).toBeNull()
  })

  it('does not plan for sets or exercises taken out during the workout', () => {
    const removed = { ...squat, deletedAt: DELETED }
    const sets = [
      ...setsOf('press', 1, 2),
      set('press', 8, { ...TODO, deletedAt: DELETED }),
      ...setsOf('squat', 0, 3),
    ]
    expect(cutShort([press, removed], sets)).toBeNull()
  })
})

describe('nextPlanDay', () => {
  it('starts a plan with no finished workouts at its first day', () => {
    expect(nextPlanDay([legs, push, pull], [], [], [])).toBe(push)
  })

  it('has no next day for a plan without days', () => {
    expect(nextPlanDay([], [workout(null, '2026-11-02T10:00:00.000Z')], [], [])).toBeUndefined()
  })

  it('follows the day of the latest finished workout, not the order they are given in', () => {
    const workouts = [
      workout(pull, '2026-11-04T10:00:00.000Z'),
      workout(push, '2026-11-02T10:00:00.000Z'),
    ]
    expect(nextPlanDay([push, pull, legs], workouts, [], [])).toBe(legs)
  })

  it('wraps round to the first day after the last one', () => {
    expect(
      nextPlanDay([push, pull, legs], [workout(legs, '2026-11-06T10:00:00.000Z')], [], []),
    ).toBe(push)
  })

  it('ignores workouts in progress, deleted, started empty or from another plan', () => {
    const otherPlanDay = day(9, 'Arms', 0, { planId: '01960000-0000-7000-8000-0000000000f2' })
    const workouts = [
      workout(push, '2026-11-02T10:00:00.000Z'),
      workout(pull, '2026-11-04T10:00:00.000Z', { endedAt: null }),
      workout(legs, '2026-11-05T10:00:00.000Z', { deletedAt: DELETED }),
      workout(null, '2026-11-06T10:00:00.000Z'),
      workout(otherPlanDay, '2026-11-07T10:00:00.000Z'),
    ]
    expect(nextPlanDay([push, pull, legs], workouts, [], [])).toBe(pull)
  })

  it('skips deleted days and does not count a workout that followed one', () => {
    const deletedPull = { ...pull, deletedAt: DELETED }
    const workouts = [
      workout(push, '2026-11-02T10:00:00.000Z'),
      workout(deletedPull, '2026-11-04T10:00:00.000Z'),
    ]
    expect(nextPlanDay([push, deletedPull, legs], workouts, [], [])).toBe(legs)
  })
})

describe('nextPlanDay after a workout given up', () => {
  const monday = workout(push, '2026-11-02T10:00:00.000Z')
  const thursday = workout(pull, '2026-11-05T10:00:00.000Z')
  const next = (...sets: WorkoutSet[]) =>
    nextPlanDay([push, pull, legs], [monday, thursday], [], sets)?.name

  it('offers the day again when only warm-ups were done', () => {
    const of = { workoutId: thursday.id }
    const warmUp = set('row', 8, { ...of, kind: 'warmup' })
    expect(next(warmUp, set('row', 8, { ...of, completedAt: null }))).toBe('Pull')
    expect(next(warmUp, set('row', 8, { ...of, deletedAt: DELETED }))).toBe('Pull')
    expect(next(warmUp, set('row', 8, of))).toBe('Legs')
  })

  it('moves on from a workout with no sets planned or done', () => {
    expect(next()).toBe('Legs')
  })

  it('offers a day picked out of turn again when it was cut short', () => {
    const slots = [slotOf('row', { workoutId: thursday.id })]
    const of = { workoutId: thursday.id }
    const toDo = { ...of, completedAt: null }
    const cut = [set('row', 8, of), set('row', 8, toDo), set('row', 8, toDo)]
    expect(nextPlanDay([push, pull, legs], [thursday], slots, cut)?.name).toBe('Pull')
    const half = [set('row', 8, of), set('row', 8, toDo)]
    expect(nextPlanDay([push, pull, legs], [thursday], slots, half)?.name).toBe('Legs')
  })

  it('reads only the latest workout, so an earlier one cut short is over', () => {
    const slots = [slotOf('press', { workoutId: monday.id })]
    const toDo = { workoutId: monday.id, completedAt: null }
    const sets = [set('press', 8, toDo), set('press', 8, toDo)]
    expect(nextPlanDay([push, pull, legs], [monday], slots, sets)?.name).toBe('Push')
    expect(nextPlanDay([push, pull, legs], [monday, thursday], slots, sets)?.name).toBe('Legs')
  })
})

describe('movePlanDay', () => {
  const moved = (days: readonly PlanDay[], id: string, direction: -1 | 1): PlanDay[] => {
    const positions = new Map(
      movePlanDay(days, id, direction).map((change) => [change.id, change.position]),
    )
    return days.map((day) => ({ ...day, position: positions.get(day.id) ?? day.position }))
  }
  const names = (days: readonly PlanDay[]) =>
    days
      .filter((day) => day.deletedAt === null)
      .toSorted((a, b) => a.position - b.position)
      .map((day) => day.name)

  it('moves the first day down and leaves it when it cannot go up', () => {
    expect(names(moved([push, pull, legs], push.id, 1))).toEqual(['Pull', 'Push', 'Legs'])
    expect(movePlanDay([push, pull, legs], push.id, -1)).toEqual([])
  })

  it('moves a middle day either way', () => {
    expect(names(moved([push, pull, legs], pull.id, -1))).toEqual(['Pull', 'Push', 'Legs'])
    expect(names(moved([push, pull, legs], pull.id, 1))).toEqual(['Push', 'Legs', 'Pull'])
  })

  it('moves the last day up and leaves it when it cannot go down', () => {
    expect(names(moved([push, pull, legs], legs.id, -1))).toEqual(['Push', 'Legs', 'Pull'])
    expect(movePlanDay([push, pull, legs], legs.id, 1)).toEqual([])
  })

  it('steps over a deleted day in one move', () => {
    const days = [push, { ...pull, deletedAt: DELETED }, legs]
    expect(names(moved(days, legs.id, -1))).toEqual(['Legs', 'Push'])
  })

  it('offers the day after the one last trained in the new order', () => {
    const workouts = [workout(push, '2026-11-02T10:00:00.000Z')]
    expect(nextPlanDay([push, pull, legs], workouts, [], [])?.name).toBe('Pull')
    // Push, Legs, Pull.
    expect(nextPlanDay(moved([push, pull, legs], legs.id, -1), workouts, [], [])?.name).toBe('Legs')
    // Pull, Push, Legs: the day trained is the one that moved.
    expect(nextPlanDay(moved([push, pull, legs], push.id, 1), workouts, [], [])?.name).toBe('Legs')
  })
})

describe('planItemsFromWorkout', () => {
  const slot = (n: number, position: number, fields: Partial<WorkoutExercise> = {}) => ({
    ...row,
    id: `01960000-0000-7000-8000-0000000000c${String(n)}`,
    workoutId: WORKOUT,
    exerciseId: `00000000-0000-7000-8000-00000000000${String(n)}`,
    position,
    supersetGroup: null,
    note: null,
    repsMin: null,
    repsMax: null,
    restS: null,
    planNote: null,
    ...fields,
  })

  it('turns completed working sets into target sets and a rep range, in slot order', () => {
    const bench = slot(1, 1, { restS: 150, planNote: 'Grip one finger out' })
    const squat = slot(2, 0)
    const sets = [
      set(bench.id, 10),
      set(bench.id, 8),
      set(bench.id, 7, { kind: 'failure' }),
      set(bench.id, 15, { kind: 'warmup' }),
      set(bench.id, 12, { kind: 'drop' }),
      set(bench.id, 3, { completedAt: null }),
      set(squat.id, 5),
    ]
    expect(planItemsFromWorkout([bench, squat], sets)).toEqual([
      {
        exerciseId: squat.exerciseId,
        position: 0,
        supersetGroup: null,
        targetSets: 1,
        repsMin: 5,
        repsMax: 5,
        restS: null,
        note: null,
      },
      {
        exerciseId: bench.exerciseId,
        position: 1,
        supersetGroup: null,
        targetSets: 3,
        repsMin: 7,
        repsMax: 10,
        restS: 150,
        note: 'Grip one finger out',
      },
    ])
  })

  it('leaves out deleted slots and exercises without a counted set', () => {
    const bench = slot(1, 0, { deletedAt: DELETED })
    const squat = slot(2, 1)
    const curl = slot(3, 2)
    const sets = [set(bench.id, 8), set(squat.id, 0, { kind: 'warmup' }), set(curl.id, 0)]
    expect(planItemsFromWorkout([bench, squat, curl], sets)).toEqual([
      {
        exerciseId: curl.exerciseId,
        position: 0,
        supersetGroup: null,
        targetSets: 1,
        repsMin: 1,
        repsMax: 1,
        restS: null,
        note: null,
      },
    ])
  })
})

describe('activePlanOf', () => {
  function plan(n: number, activatedAt: string | null, fields: Partial<Plan> = {}): Plan {
    return {
      ...row,
      id: `01960000-0000-7000-8000-00000000010${String(n)}`,
      name: `Plan ${String(n)}`,
      activatedAt,
      ...fields,
    }
  }

  it('is undefined when no plan has been made active', () => {
    expect(activePlanOf([])).toBeUndefined()
    expect(activePlanOf([plan(1, null), plan(2, null)])).toBeUndefined()
  })

  it('picks the plan made active most recently', () => {
    const first = plan(1, '2026-11-02T10:00:00.000Z')
    const later = plan(2, '2026-11-05T10:00:00.000Z')
    expect(activePlanOf([later, first, plan(3, null)])).toBe(later)
    expect(activePlanOf([first, later])).toBe(later)
  })

  it('skips a deleted plan', () => {
    const kept = plan(1, '2026-11-02T10:00:00.000Z')
    const deleted = plan(2, '2026-11-05T10:00:00.000Z', { deletedAt: DELETED })
    expect(activePlanOf([kept, deleted])).toBe(kept)
  })
})
