import { describe, expect, it } from 'vitest'

import { factCorrectionSchema } from '../schemas/fact-correction.ts'
import { mealItemSchema, mealSchema } from '../schemas/food.ts'
import { localDateSchema } from '../schemas/row.ts'
import { workoutExerciseSchema, workoutSchema, workoutSetSchema } from '../schemas/workout.ts'
import {
  knownFacts,
  measuredMaintenance,
  proteinNudgeEndHour,
  usualBreakfastFoods,
} from './known-facts.ts'
import { addDays } from './nutrition.ts'

const empty = {
  today: localDateSchema.parse('2026-12-02'),
  timeZone: 'Asia/Kuala_Lumpur',
  workouts: [],
  slots: [],
  sets: [],
  custom: [],
  plans: [],
  planItems: [],
  weights: [],
  measurements: [],
  meals: [],
  items: [],
  corrections: [],
}

describe('knownFacts', () => {
  it('is still learning every fact with no records', () => {
    const facts = knownFacts(empty)
    expect(
      [
        facts.body.maintenance,
        facts.body.gain,
        facts.training.days,
        facts.training.start,
        facts.training.rest,
        facts.training.pace,
        facts.food.weekendProtein,
        facts.food.breakfast,
      ].map(({ status }) => status),
    ).toEqual(Array.from({ length: 8 }, () => 'learning'))
  })

  it("puts the user's correction over a fact still being learned", () => {
    const correction = factCorrectionSchema.parse({
      id: '0193a000-0000-7000-8000-000000000001',
      userId: null,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
      deletedAt: null,
      correction: { fact: 'startTime', hour: 19, minute: 30 },
    })
    const { training } = knownFacts({ ...empty, corrections: [correction] })
    expect(training.start).toMatchObject({
      status: 'corrected',
      value: { hour: 19, minute: 30 },
      learned: { status: 'learning' },
    })
    expect(training.days.status).toBe('learning')
  })
})

const row = (index: number) => ({
  id: `0193a000-0000-7000-8000-${String(index).padStart(12, '0')}`,
  userId: null,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
  deletedAt: null,
})

// One 2,600 kcal meal a day on the 20 days before `empty.today`, and a
// weigh-in every other day over four weeks rising 0.35 kg a week.
const meals = Array.from({ length: 20 }, (_, index) =>
  mealSchema.parse({
    ...row(index + 1),
    eatenAt: '2026-11-20T04:00:00.000Z',
    localDate: addDays(empty.today, index - 20),
    mealType: 'lunch',
    name: null,
    photoKey: null,
  }),
)
const items = meals.map(({ id }, index) =>
  mealItemSchema.parse({
    ...row(index + 101),
    mealId: id,
    position: 0,
    name: 'Nasi lemak',
    grams: 900,
    proteinG: 120,
    kcal: 2600,
    source: 'manual',
    aiRaw: null,
  }),
)
const weights = Array.from({ length: 14 }, (_, index) => ({
  localDate: addDays(empty.today, 2 * index - 26),
  weightKg: 60 + (0.35 / 7) * (2 * index),
}))

describe('measuredMaintenance', () => {
  // The same days with a dinner of 600 kcal after a lunch of 2,000.
  const lunches = items.map((item) => ({ ...item, kcal: 2000 }))
  const dinners = meals.map((meal, index) => ({
    ...meal,
    ...row(index + 601),
    mealType: 'dinner' as const,
  }))
  const dinnerItems = items.map((item, index) => ({
    ...item,
    ...row(index + 701),
    mealId: row(index + 601).id,
    kcal: 600,
  }))
  const eaten = {
    ...empty,
    weights,
    meals: [...meals, ...dinners],
    items: [...lunches, ...dinnerItems],
  }

  it('is null while the fact is still being learned', () => {
    expect(
      measuredMaintenance({ ...eaten, meals: [...meals.slice(0, 13), ...dinners.slice(0, 13)] }),
    ).toBeNull()
  })

  it('is the learned figure with the full days behind it', () => {
    // 2,600 kcal less 0.35 kg a week at 7,700 kcal a kg.
    expect(measuredMaintenance(eaten)).toEqual({
      kcal: 2215,
      source: 'log',
      foodDays: 20,
    })
  })

  it('is not learned from days with only a lunch', () => {
    expect(measuredMaintenance({ ...eaten, meals })).toBeNull()
  })

  it("puts the user's own figure over the learned one", () => {
    const correction = factCorrectionSchema.parse({
      ...row(999),
      correction: { fact: 'maintenanceEnergy', kcal: 2500 },
    })
    expect(measuredMaintenance({ ...eaten, corrections: [correction] })).toEqual({
      kcal: 2500,
      source: 'own',
    })
  })
})

// Workouts of one set on the Mondays and Wednesdays of the four full weeks
// before `empty.today` (a Wednesday), each started at `clock` in Kuala Lumpur.
function routine(clock: (index: number) => string) {
  const dates = [0, 7, 14, 21].flatMap((days) => [
    addDays(empty.today, days - 30),
    addDays(empty.today, days - 28),
  ])
  const workouts = dates.map((localDate, index) =>
    workoutSchema.parse({
      ...row(index + 201),
      startedAt: new Date(`${localDate}T${clock(index)}:00+08:00`).toISOString(),
      endedAt: new Date(`${localDate}T23:30:00+08:00`).toISOString(),
      planDayId: null,
      localDate,
      note: null,
      restStartedAt: null,
      restEndsAt: null,
    }),
  )
  const exerciseId = row(400).id
  const slots = workouts.map(({ id }, index) =>
    workoutExerciseSchema.parse({
      ...row(index + 301),
      workoutId: id,
      exerciseId,
      position: 0,
      supersetGroup: null,
      note: null,
      repsMin: null,
      repsMax: null,
      restS: null,
      planNote: null,
    }),
  )
  const sets = workouts.map(({ id, startedAt }, index) =>
    workoutSetSchema.parse({
      ...row(index + 501),
      workoutExerciseId: row(index + 301).id,
      workoutId: id,
      exerciseId,
      position: 0,
      kind: 'working',
      weightKg: 60,
      reps: 8,
      rpe: null,
      completedAt: startedAt,
      durationS: null,
      distanceM: null,
      level: null,
      energyKcal: null,
      avgHeartRateBpm: null,
      inclinePct: null,
      floors: null,
    }),
  )
  return { ...empty, workouts, slots, sets }
}

const correct = (correction: object) => factCorrectionSchema.parse({ ...row(901), correction })

describe('proteinNudgeEndHour', () => {
  it('is 21:00 while the start time is still being learned', () => {
    expect(proteinNudgeEndHour(empty)).toBe(21)
  })

  it('stays at 21:00 for a usual start up to 18:00', () => {
    expect(proteinNudgeEndHour(routine(() => '07:00'))).toBe(21)
    expect(proteinNudgeEndHour(routine(() => '18:00'))).toBe(21)
  })

  it('ends three hours after a later usual start, and by 23:00', () => {
    expect(proteinNudgeEndHour(routine(() => '19:30'))).toBe(22.5)
    expect(proteinNudgeEndHour(routine(() => '21:15'))).toBe(23)
  })

  it('stays at 21:00 when the start time varies', () => {
    const clocks = ['16:00', '18:00', '20:00', '22:00']
    const varied = routine((index) => clocks[index % 4] ?? '16:00')
    expect(proteinNudgeEndHour(varied)).toBe(21)
  })

  it("follows the user's own start time over the learned one", () => {
    const early = [correct({ fact: 'startTime', hour: 7, minute: 0 })]
    const late = [correct({ fact: 'startTime', hour: 19, minute: 45 })]
    expect(proteinNudgeEndHour({ ...routine(() => '19:30'), corrections: early })).toBe(21)
    expect(proteinNudgeEndHour({ ...routine(() => '07:00'), corrections: late })).toBe(22.75)
    expect(proteinNudgeEndHour({ ...empty, corrections: late })).toBe(22.75)
  })

  it('moves only on the usual training days, learned or corrected', () => {
    const evenings = routine(() => '19:30')
    const thursday = addDays(empty.today, 1)
    expect(proteinNudgeEndHour({ ...evenings, today: thursday })).toBe(21)
    const corrections = [correct({ fact: 'trainingDays', weekdays: [2, 4] })]
    expect(proteinNudgeEndHour({ ...evenings, today: thursday, corrections })).toBe(22.5)
    expect(proteinNudgeEndHour({ ...evenings, corrections })).toBe(21)
  })
})

describe('usualBreakfastFoods', () => {
  // The logged lunches as breakfasts: oats every day, more grams each day, and
  // a banana on the last two.
  const breakfasts = meals.map((meal) => ({ ...meal, mealType: 'breakfast' as const }))
  const oats = items.map((item, index) => ({
    ...item,
    createdAt: `${breakfasts[index]?.localDate ?? ''}T00:00:00.000Z`,
    name: 'Oats',
    grams: 60 + index,
  }))
  const bananas = oats
    .slice(-2)
    .map((item, index) => ({ ...item, ...row(index + 201), name: 'Banana' }))

  it('is empty while the fact is still being learned', () => {
    expect(
      usualBreakfastFoods({ ...empty, meals: breakfasts.slice(0, 7), items: oats.slice(0, 7) }),
    ).toEqual([])
  })

  it('gives the regular foods with the portion of the latest breakfast', () => {
    // A later snack of oats is not a breakfast, so its portion does not count.
    const snack = { ...meals[0], ...row(301), mealType: 'snack' as const }
    const snackOats = { ...oats[0], ...row(302), mealId: snack.id, grams: 200 }
    const input = {
      ...empty,
      meals: [...breakfasts, mealSchema.parse(snack)],
      items: [
        ...oats,
        ...bananas,
        mealItemSchema.parse({ ...snackOats, createdAt: '2026-12-02T00:00:00.000Z' }),
      ],
    }
    expect(usualBreakfastFoods(input)).toMatchObject([{ name: 'Oats', grams: 79 }])
  })

  it('counts a food logged twice that morning twice', () => {
    const second = mealItemSchema.parse({ ...oats.at(-1), ...row(303) })
    expect(usualBreakfastFoods({ ...empty, meals: breakfasts, items: [...oats, second] })).toEqual([
      { name: 'Oats', grams: 158, proteinG: 240, kcal: 5200 },
    ])
  })

  it('does not take the portion of an old breakfast logged late', () => {
    const late = oats.map((item, index) =>
      index === 0 ? { ...item, createdAt: '2026-12-02T00:00:00.000Z' } : item,
    )
    expect(usualBreakfastFoods({ ...empty, meals: breakfasts, items: late })).toMatchObject([
      { grams: 79 },
    ])
  })
})
