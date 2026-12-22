import { describe, expect, it } from 'vitest'

import { builtInId } from '../built-in-exercises.ts'
import { domainConfig } from '../config.ts'
import { PLAN_TEMPLATES } from '../plan-templates.ts'
import { factCorrectionSchema } from '../schemas/fact-correction.ts'
import { type PlanDay, planDaySchema, planItemSchema, planSchema } from '../schemas/plan.ts'
import { localDateSchema } from '../schemas/row.ts'
import { addDays } from './nutrition.ts'
import { lowMusclePlan, planFit, trainingFrequency } from './plan-fit.ts'

const BENCH = builtInId(1)
const FLY = builtInId(8)

const id = (n: number) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`
const row = {
  userId: null,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
  deletedAt: null,
}
const plan = planSchema.parse({ ...row, id: id(900), name: 'Plan', activatedAt: row.createdAt })
const day = (position: number) =>
  planDaySchema.parse({
    ...row,
    id: id(910 + position),
    planId: plan.id,
    name: `Day ${String(position + 1)}`,
    position,
  })
let nextItem = 1000
const item = (
  { id: planDayId, planId }: PlanDay,
  exerciseId: string,
  targetSets: number,
  supersetGroup: number | null = null,
) => {
  nextItem += 1
  return planItemSchema.parse({
    ...row,
    id: id(nextItem),
    planId,
    planDayId,
    exerciseId,
    position: nextItem,
    supersetGroup,
    targetSets,
    repsMin: 8,
    repsMax: 12,
    restS: null,
    note: null,
  })
}
const A = day(0)
const B = day(1)
const daysAWeek = (daysPerWeek: number) => ({ daysPerWeek, basis: 'log' as const })
const chestOf = (fit: ReturnType<typeof planFit>) =>
  fit?.short.find(({ muscle }) => muscle === 'chest')

// Tuesday 22 December 2026. Finished workouts with one working set each.
const TODAY = localDateSchema.parse('2026-12-22')
const MONDAY = addDays(TODAY, -1)
function log(daysAgo: number[]) {
  const dates = daysAgo.map((ago) => addDays(MONDAY, -ago))
  return {
    workouts: dates.map((localDate, index) => ({
      id: `w${String(index)}`,
      localDate,
      planDayId: A.id,
      endedAt: `${localDate}T12:00:00.000Z`,
      deletedAt: null,
    })),
    sets: dates.map((localDate, index) => ({
      workoutId: `w${String(index)}`,
      exerciseId: BENCH,
      kind: 'working' as const,
      completedAt: `${localDate}T11:00:00.000Z`,
      deletedAt: null,
    })),
  }
}

describe('trainingFrequency', () => {
  const base = { today: TODAY, corrections: [] }

  it('is not known before three full weeks', () => {
    expect(trainingFrequency({ ...base, ...log([3, 5, 10]) })).toBeNull()
  })

  it('takes the usual week, whatever its weekdays, and leaves out a week off', () => {
    // Three, none, three, two and three workouts in the last five full weeks.
    const workouts = log([1, 3, 6, 15, 18, 20, 23, 27, 29, 31, 34])
    expect(trainingFrequency({ ...base, ...workouts })).toEqual(daysAWeek(3))
  })

  it('counts two workouts on one day as one day', () => {
    expect(trainingFrequency({ ...base, ...log([1, 1, 8, 8, 15, 15]) })).toEqual(daysAWeek(1))
  })

  it("puts the user's own training days first", () => {
    const corrections = [
      factCorrectionSchema.parse({
        ...row,
        id: id(1),
        correction: { fact: 'trainingDays', weekdays: [1, 2, 4, 5] },
      }),
    ]
    expect(trainingFrequency({ ...base, ...log([1, 8, 15]), corrections })).toEqual({
      daysPerWeek: 4,
      basis: 'own',
    })
  })
})

describe('planFit', () => {
  it('says nothing of a plan still being put together', () => {
    const plans = { custom: [], frequency: daysAWeek(3) }
    expect(planFit({ ...plans, planDays: [], planItems: [] })).toBeNull()
    expect(planFit({ ...plans, planDays: [A], planItems: [] })).toBeNull()
    expect(planFit({ ...plans, planDays: [A, B], planItems: [item(A, BENCH, 3)] })).toBeNull()
  })

  it('scales the plan to how often it is trained', () => {
    const plans = {
      planDays: [A, B],
      planItems: [item(A, BENCH, 4), item(B, builtInId(43), 4)],
      custom: [],
    }
    // Two days trained four times a week: the bench day comes twice.
    expect(chestOf(planFit({ ...plans, frequency: daysAWeek(4) }))).toBeUndefined()
    expect(chestOf(planFit({ ...plans, frequency: daysAWeek(2) }))).toMatchObject({
      weeklySets: 4,
      changes: [{ exerciseId: BENCH, dayName: 'Day 1', fromSets: 4, toSets: 5 }],
    })
  })

  it('adds no set too many when the days do not divide evenly', () => {
    const C = day(2)
    // Two of three days a week: 6 sets a round are 4 a week, and 7.5 are 5.
    const fitWith = (benchSets: number) =>
      planFit({
        planDays: [A, B, C],
        planItems: [item(A, BENCH, benchSets), item(B, FLY, 3), item(C, builtInId(43), 3)],
        custom: [],
        frequency: daysAWeek(2),
      })
    expect(chestOf(fitWith(3))?.changes).toMatchObject([{ exerciseId: BENCH, toSets: 5 }])
    expect(chestOf(fitWith(5))).toBeUndefined()
    // Barbell bench press counts half for the triceps: 6.5 a round need one more.
    const triceps = planFit({
      planDays: [A, B, C],
      planItems: [item(A, BENCH, 5), item(B, builtInId(38), 4), item(C, builtInId(43), 3)],
      custom: [],
      frequency: daysAWeek(2),
    })?.short.find(({ muscle }) => muscle === 'triceps')
    expect(triceps?.changes).toMatchObject([{ fromSets: 4, toSets: 5 }])
  })

  it('spreads what is missing over two exercises, without passing the limits', () => {
    const planItems = [item(A, BENCH, 1), item(B, FLY, 1)]
    expect(
      chestOf(planFit({ planDays: [A, B], planItems, custom: [], frequency: daysAWeek(2) })),
    ).toMatchObject({
      changes: [
        { exerciseId: BENCH, toSets: 3 },
        { exerciseId: FLY, toSets: 2 },
      ],
    })
  })

  it('leaves supersets alone and names a main group without an exercise', () => {
    const planItems = [item(A, BENCH, 1, 1), item(A, builtInId(17), 1, 1)]
    const fit = planFit({ planDays: [A], planItems, custom: [], frequency: daysAWeek(1) })
    expect(fit?.short.map(({ muscle, changes }) => [muscle, changes.length])).toEqual([
      ['chest', 0],
      ['back', 0],
      ['shoulders', 0],
      ['quads', 0],
      ['hamstrings', 0],
    ])
  })

  it('is content with the main groups of every template before the frequency is known', () => {
    for (const template of PLAN_TEMPLATES) {
      const planDays = template.days.map((_, index) => day(index))
      const planItems = planDays.flatMap((planDay, index) =>
        (template.days[index]?.items ?? []).map((one) =>
          item(planDay, one.exerciseId, one.targetSets),
        ),
      )
      const fit = planFit({ planDays, planItems, custom: [], frequency: null })
      const main: readonly string[] = domainConfig.planFit.mainGroups
      expect(
        fit?.short.filter(({ muscle }) => main.includes(muscle)),
        template.id,
      ).toEqual([])
    }
  })
})

describe('lowMusclePlan', () => {
  // The bench day done once in each of the last two weeks, four sets each time.
  const { workouts } = log([0, 7])
  const sets = workouts.flatMap(({ id: workoutId, endedAt }) =>
    Array.from({ length: 4 }, () => ({
      workoutId,
      exerciseId: BENCH,
      kind: 'working' as const,
      completedAt: endedAt,
      deletedAt: null,
    })),
  )
  const input = {
    low: { muscle: 'chest' as const, weeklySets: [4, 4], exerciseId: BENCH },
    today: TODAY,
    plans: [plan],
    planDays: [A],
    planItems: [item(A, BENCH, 4)],
    custom: [],
    workouts,
    sets,
  }

  it('asks for more sets when the plan is short of them too', () => {
    const fit = planFit({ ...input, frequency: daysAWeek(1) })
    expect(lowMusclePlan({ ...input, fit })).toMatchObject({
      kind: 'add',
      changes: [{ fromSets: 4, toSets: 5 }],
    })
  })

  it('asks for the workouts, not more sets, when the plan has enough', () => {
    const fit = planFit({ ...input, frequency: daysAWeek(3) })
    expect(lowMusclePlan({ ...input, fit })).toEqual({
      kind: 'enough',
      weeklySets: 12,
      daysPerWeek: 3,
    })
  })
})
