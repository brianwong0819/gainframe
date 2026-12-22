import { describe, expect, it } from 'vitest'

import { planDaySchema, planItemSchema, planSchema } from '../schemas/plan.ts'
import { localDateSchema } from '../schemas/row.ts'
import { planSetAdvice } from './plan-sets.ts'

const id = (n: number) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`
const date = (text: string) => localDateSchema.parse(text)

// Built-in exercises.
const BENCH = id(1)
const INCLINE = id(4)
const FLY = id(8)
const SQUAT = id(43)

const PUSH = id(901)
const UPPER = id(902)

const row = {
  userId: null,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
  deletedAt: null,
}
const plan = planSchema.parse({
  ...row,
  id: id(900),
  name: 'Split',
  activatedAt: '2026-11-01T00:00:00.000Z',
})
const planDays = [
  planDaySchema.parse({ ...row, id: UPPER, planId: plan.id, name: 'Upper', position: 1 }),
  planDaySchema.parse({ ...row, id: PUSH, planId: plan.id, name: 'Push', position: 0 }),
]

const item = (
  n: number,
  planDayId: string,
  exerciseId: string,
  targetSets: number,
  values: { supersetGroup?: number; deletedAt?: string } = {},
) =>
  planItemSchema.parse({
    ...row,
    id: id(n),
    planId: plan.id,
    planDayId,
    exerciseId,
    position: n,
    supersetGroup: null,
    targetSets,
    repsMin: 8,
    repsMax: 12,
    restS: null,
    note: null,
    ...values,
  })

// Finished workouts: day, plan day followed, sets done of each exercise.
type Session = [day: string, planDayId: string | null, sets: Record<string, number>]

function log(sessions: Session[]) {
  return {
    workouts: sessions.map(([day, planDayId], index) => ({
      id: `w${String(index)}`,
      localDate: date(day),
      planDayId,
      endedAt: `${day}T12:00:00.000Z`,
      deletedAt: null,
    })),
    sets: sessions.flatMap(([day, , counts], index) =>
      Object.entries(counts).flatMap(([exerciseId, count]) =>
        Array.from({ length: count }, () => ({
          workoutId: `w${String(index)}`,
          exerciseId,
          kind: 'working' as const,
          completedAt: `${day}T11:00:00.000Z`,
          deletedAt: null,
        })),
      ),
    ),
  }
}

// Two weeks in which both days were trained once each: one round a week, so a
// weekly set is one set more in the plan.
const twoWeeks = (push: Record<string, number>, upper: Record<string, number> = {}) =>
  log([
    ['2026-11-23', PUSH, push],
    ['2026-11-26', UPPER, upper],
    ['2026-11-30', PUSH, push],
    ['2026-12-03', UPPER, upper],
  ])

const base = {
  muscle: 'chest' as const,
  exerciseId: BENCH,
  addSets: 2,
  from: date('2026-11-21'),
  to: date('2026-12-04'),
  plans: [plan],
  planDays,
  custom: [],
}

const steps = (advice: ReturnType<typeof planSetAdvice>) =>
  advice?.kind === 'add'
    ? advice.changes.map(({ dayName, exerciseId, fromSets, toSets }) => [
        dayName,
        exerciseId,
        fromSets,
        toSets,
      ])
    : advice

describe('planSetAdvice', () => {
  it('gives the sets to the exercise the advice is about', () => {
    const advice = planSetAdvice({
      ...base,
      ...twoWeeks({ [BENCH]: 3, [INCLINE]: 3 }),
      planItems: [item(1, PUSH, INCLINE, 3), item(2, PUSH, BENCH, 3), item(3, PUSH, SQUAT, 3)],
    })
    expect(steps(advice)).toEqual([['Push', BENCH, 3, 5]])
  })

  it('divides the weekly sets by how often the plan is trained', () => {
    // A one-day plan three times a week: one more set each time is enough.
    const sessions = ['21', '23', '25', '28', '30'].map((day): Session => [
      `2026-11-${day}`,
      PUSH,
      { [BENCH]: 3 },
    ])
    const advice = planSetAdvice({
      ...base,
      ...log([...sessions, ['2026-12-02', PUSH, { [BENCH]: 3 }]]),
      planDays: planDays.filter(({ id: dayId }) => dayId === PUSH),
      planItems: [item(1, PUSH, BENCH, 3)],
    })
    expect(steps(advice)).toEqual([['Push', BENCH, 3, 4]])
  })

  it('spreads what does not fit over a second exercise, within the limits', () => {
    const advice = planSetAdvice({
      ...base,
      ...twoWeeks({ [BENCH]: 4 }, { [BENCH]: 5, [INCLINE]: 3, [FLY]: 3 }),
      addSets: 5,
      planItems: [
        item(1, PUSH, BENCH, 4),
        item(2, UPPER, INCLINE, 3),
        item(3, UPPER, BENCH, 5),
        item(4, UPPER, FLY, 3),
      ],
    })
    expect(steps(advice)).toEqual([
      ['Push', BENCH, 4, 5],
      ['Upper', INCLINE, 3, 5],
    ])
  })

  it('adds on top of what is done when that is more than planned', () => {
    const advice = planSetAdvice({
      ...base,
      ...twoWeeks({ [BENCH]: 3 }),
      planItems: [item(1, PUSH, BENCH, 2)],
    })
    expect(steps(advice)).toEqual([['Push', BENCH, 2, 5]])
  })

  it('counts an exercise listed twice in a day once', () => {
    const advice = planSetAdvice({
      ...base,
      ...twoWeeks({ [BENCH]: 4 }),
      planItems: [item(1, PUSH, BENCH, 2), item(2, PUSH, BENCH, 2)],
    })
    expect(steps(advice)).toEqual([['Push', BENCH, 2, 4]])
  })

  it('leaves drop sets out, as a plan’s sets do', () => {
    const trained = twoWeeks({ [BENCH]: 5 })
    const seen = new Map<string, number>()
    const sets = trained.sets.map((set) => {
      const n = (seen.get(set.workoutId) ?? 0) + 1
      seen.set(set.workoutId, n)
      return n > 3 ? { ...set, kind: 'drop' as const } : set
    })
    const planItems = [item(1, PUSH, BENCH, 3)]
    const advice = planSetAdvice({ ...base, ...trained, sets, planItems })
    expect(steps(advice)).toEqual([['Push', BENCH, 3, 5]])
  })

  it('leaves supersets alone, and a superset does not use up the limit', () => {
    const superset = (sets: number) => [
      item(1, PUSH, BENCH, sets, { supersetGroup: 0 }),
      item(2, PUSH, INCLINE, sets, { supersetGroup: 0 }),
    ]
    const trained = twoWeeks({ [BENCH]: 3, [INCLINE]: 3, [FLY]: 3 })
    expect(planSetAdvice({ ...base, ...trained, planItems: superset(3) })).toBeNull()
    const planItems = [...superset(4), item(3, PUSH, FLY, 3)]
    expect(steps(planSetAdvice({ ...base, ...trained, addSets: 5, planItems }))).toEqual([
      ['Push', FLY, 3, 5],
    ])
  })

  it('does not add again until most of the workouts hold the added sets', () => {
    const planItems = [item(1, PUSH, BENCH, 5)]
    const ahead = { kind: 'ahead', dayName: 'Push', exerciseId: BENCH, plannedSets: 5 }
    expect(planSetAdvice({ ...base, ...twoWeeks({ [BENCH]: 3 }), planItems })).toEqual({
      ...ahead,
      recentSets: 3,
    })
    const once = log([
      ['2026-11-23', PUSH, { [BENCH]: 3 }],
      ['2026-11-26', UPPER, {}],
      ['2026-11-30', PUSH, { [BENCH]: 5 }],
      ['2026-12-03', UPPER, {}],
    ])
    expect(planSetAdvice({ ...base, ...once, planItems })).toEqual({ ...ahead, recentSets: 4 })
  })

  it('tops up a plan that covers less than half of the advice, once', () => {
    const advise = (benchSets: number) =>
      planSetAdvice({
        ...base,
        ...twoWeeks({ [BENCH]: 2 }),
        addSets: 3,
        planItems: [item(1, PUSH, BENCH, benchSets)],
      })
    expect(steps(advise(3))).toEqual([['Push', BENCH, 3, 4]])
    expect(advise(4)).toMatchObject({ kind: 'ahead', plannedSets: 4, recentSets: 2 })
  })

  it('does not offer more right after limited changes were applied', () => {
    const advise = (bench: number, incline: number) =>
      planSetAdvice({
        ...base,
        ...twoWeeks({ [BENCH]: 4, [INCLINE]: 4, [FLY]: 3 }),
        addSets: 5,
        planItems: [
          item(1, PUSH, BENCH, bench),
          item(2, PUSH, INCLINE, incline),
          item(3, PUSH, FLY, 3),
        ],
      })
    expect(steps(advise(4, 4))).toEqual([
      ['Push', BENCH, 4, 5],
      ['Push', INCLINE, 4, 5],
    ])
    expect(advise(5, 5)).toMatchObject({ kind: 'ahead', exerciseId: BENCH })
  })

  it('names a planned exercise that most workouts of its day skipped', () => {
    const planItems = [item(1, PUSH, BENCH, 3)]
    const ahead = { kind: 'ahead', plannedSets: 3 }
    expect(planSetAdvice({ ...base, ...twoWeeks({ [SQUAT]: 3 }), planItems })).toMatchObject({
      ...ahead,
      recentSets: 0,
    })
    const skippedOnce = log([
      ['2026-11-23', PUSH, { [BENCH]: 3 }],
      ['2026-11-30', PUSH, { [SQUAT]: 3 }],
    ])
    expect(planSetAdvice({ ...base, ...skippedOnce, addSets: 1, planItems })).toMatchObject({
      ...ahead,
      recentSets: 2,
    })
  })

  it('reads any workout with the exercise when none followed the plan day', () => {
    const trained = twoWeeks({ [BENCH]: 3 })
    const workouts = trained.workouts.map((workout) => ({ ...workout, planDayId: null }))
    const planItems = [item(1, PUSH, BENCH, 3)]
    const advice = planSetAdvice({ ...base, ...trained, workouts, planItems })
    expect(steps(advice)).toEqual([['Push', BENCH, 3, 5]])
  })

  it('ignores a workout still in progress', () => {
    const trained = twoWeeks({ [BENCH]: 3 })
    const open = log([['2026-12-04', PUSH, { [BENCH]: 1 }]])
    const advice = planSetAdvice({
      ...base,
      workouts: [
        ...trained.workouts,
        ...open.workouts.map((workout) => ({ ...workout, id: 'open', endedAt: null })),
      ],
      sets: [...trained.sets, ...open.sets.map((set) => ({ ...set, workoutId: 'open' }))],
      planItems: [item(1, PUSH, BENCH, 3)],
    })
    expect(steps(advice)).toEqual([['Push', BENCH, 3, 5]])
  })

  it('has nothing to say without a current plan, a matching exercise or room', () => {
    const bench = item(1, PUSH, BENCH, 5)
    const cases = [
      { plans: [{ ...plan, activatedAt: null }], planItems: [item(1, PUSH, BENCH, 3)] },
      { planItems: [item(1, PUSH, SQUAT, 3)] },
      { planItems: [{ ...bench, targetSets: 3, deletedAt: row.createdAt }] },
      { planItems: [bench] },
    ]
    for (const values of cases) {
      const trained = twoWeeks({ [BENCH]: 5, [SQUAT]: 3 })
      expect(planSetAdvice({ ...base, ...trained, ...values })).toBeNull()
    }
  })
})
