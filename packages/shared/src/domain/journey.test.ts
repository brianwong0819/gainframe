import { describe, expect, it } from 'vitest'

import { BUILT_IN_EXERCISES } from '../built-in-exercises.ts'
import { type LocalDate, localDateSchema } from '../schemas/row.ts'
import type { Workout, WorkoutExercise, WorkoutSet } from '../schemas/workout.ts'
import type { DailyWeight } from './body-weight.ts'
import { journey, type JourneyInput, type LoggedFoodDay, streakWeeks } from './journey.ts'
import { milestones } from './milestones.ts'
import { addDays } from './nutrition.ts'
import { loadRules } from './workout.ts'
import { strengthHistory, summarizeHistory } from './workout-summary.ts'

const date = (text: string) => localDateSchema.parse(text)
const row = {
  userId: null,
  createdAt: '2026-10-01T10:00:00.000Z',
  updatedAt: '2026-10-01T10:00:00.000Z',
  deletedAt: null,
}
const found = BUILT_IN_EXERCISES.find(({ nameEn }) => nameEn === 'Barbell bench press')
if (found === undefined) throw new Error('bench press')
const bench = found

let nextId = 0
const uuid = () => {
  nextId += 1
  return `01960000-0000-7000-8000-${String(nextId).padStart(12, '0')}`
}

// One finished workout of an hour on each day, with `sets` bench press
// singles at its weight (a single is its own estimated 1RM).
function training(days: readonly (readonly [LocalDate, number])[], sets = 3) {
  const workouts: Workout[] = []
  const slots: WorkoutExercise[] = []
  const done: WorkoutSet[] = []
  for (const [day, weightKg] of days) {
    const workout: Workout = {
      ...row,
      id: uuid(),
      startedAt: `${day}T10:00:00.000Z`,
      endedAt: `${day}T11:00:00.000Z`,
      planDayId: null,
      localDate: day,
      note: null,
      restStartedAt: null,
      restEndsAt: null,
    }
    const slot: WorkoutExercise = {
      ...row,
      id: uuid(),
      workoutId: workout.id,
      exerciseId: bench.id,
      position: 0,
      supersetGroup: null,
      note: null,
      repsMin: 1,
      repsMax: 3,
      restS: null,
      planNote: null,
    }
    workouts.push(workout)
    slots.push(slot)
    for (let position = 0; position < sets; position += 1) {
      done.push({
        ...row,
        id: uuid(),
        workoutExerciseId: slot.id,
        workoutId: workout.id,
        exerciseId: slot.exerciseId,
        position,
        weightKg,
        reps: 1,
        kind: position === 0 ? 'warmup' : 'working',
        rpe: null,
        durationS: null,
        distanceM: null,
        level: null,
        energyKcal: null,
        avgHeartRateBpm: null,
        inclinePct: null,
        floors: null,
        completedAt: `${day}T10:30:00.000Z`,
      })
    }
  }
  const entries = summarizeHistory({ workouts, slots, sets: done, load: loadRules([]) })
  const points = strengthHistory({
    exerciseId: bench.id,
    workouts,
    sets: done,
    measure: 'e1rm',
  })
  return { entries, lifts: [{ exerciseId: bench.id, measure: 'e1rm' as const, points }] }
}

const empty = (today: LocalDate): JourneyInput => ({
  today,
  entries: [],
  lifts: [],
  weights: [],
  foodDays: [],
  proteinTargetG: null,
})

describe('journey', () => {
  it('is null before the first finished workout', () => {
    expect(journey(empty(date('2026-11-29')))).toBeNull()
  })

  it('shows a first day with one workout, no weigh-in and no food log', () => {
    const today = date('2026-11-25')
    const log = training([[today, 40]])
    const result = journey({ ...empty(today), ...log })
    expect(result).toMatchObject({
      dayOne: today,
      day: 1,
      workouts: 1,
      weight: null,
      compare: null,
      lifts: [],
      streakWeeks: 0,
      protein: null,
    })
    expect(result?.grid).toHaveLength(1)
    expect(result?.grid[0]?.days.map(({ inSpan, trained }) => [inSpan, trained])).toEqual([
      [false, false],
      [false, false],
      [true, true],
      [false, false],
      [false, false],
      [false, false],
      [false, false],
    ])
    if (result === null) return
    expect(milestones({ journey: result, entries: log.entries, phase: null, today })).toEqual({
      reached: [{ kind: 'firstWorkout', localDate: today, workoutId: log.entries[0]?.workout.id }],
      next: { goal: { kind: 'workouts', count: 10 }, remaining: 9, progress: 0.1 },
    })
  })

  describe('eight weeks of three workouts, daily weigh-ins and meals', () => {
    const dayOne = date('2026-10-05') // a Monday
    const today = addDays(dayOne, 55) // the eighth Sunday
    // Monday, Wednesday and Friday; the bench press rises 1 kg a workout.
    const days = Array.from({ length: 24 }, (_, index) => {
      const offset = Math.floor(index / 3) * 7 + (index % 3) * 2
      return [addDays(dayOne, offset), 45 + index] as const
    })
    const log = training(days)
    const weights: DailyWeight[] = Array.from({ length: 56 }, (_, day) => ({
      localDate: addDays(dayOne, day),
      weightKg: 60 + 0.045 * day,
    }))
    // Protein under the target for four weeks, then over it; today so far, 20 g.
    const foodDays: LoggedFoodDay[] = Array.from({ length: 56 }, (_, day) => ({
      localDate: addDays(dayOne, day),
      meals: 3,
      mainMeals: 3,
      proteinG: day === 55 ? 20 : day < 28 ? 100 : 130,
      kcal: day === 55 ? 400 : day < 28 ? 2500 : 2900,
    }))
    const input = { today, ...log, weights, foodDays, proteinTargetG: 120 }
    const result = journey(input)
    if (result === null) throw new Error('journey')

    it('counts days and workouts from day one', () => {
      expect(result.dayOne).toBe(dayOne)
      expect(result.day).toBe(56)
      expect(result.workouts).toBe(24)
    })

    it('compares the first seven days with the last seven, leaving today out of the food', () => {
      const week = { workouts: 3, workingSets: 6, sessionS: 3600 }
      expect(result.compare).toMatchObject({
        first: { proteinG: 100, kcal: 2500, ...week },
        last: { proteinG: 130, kcal: 2900, ...week },
      })
      expect(result.compare?.first.weightKg).toBeCloseTo(60.135, 6)
      expect(result.compare?.last.weightKg).toBeCloseTo(62.34, 6)
    })

    it('leaves partly logged days out of the food of both weeks', () => {
      // Two small meals on days 2 to 7 and on five of the last seven days:
      // judged by those weeks alone, two meals would look usual.
      const partial = foodDays.map((food, day) =>
        (day > 0 && day < 7) || (day > 48 && day < 54)
          ? { ...food, meals: 2, mainMeals: 2, proteinG: 45, kcal: 900 }
          : food,
      )
      expect(journey({ ...input, foodDays: partial })?.compare).toMatchObject({
        first: { proteinG: 100, kcal: 2500 },
        last: { proteinG: 130, kcal: 2900 },
      })
    })

    it('reads the weight from the first week to the latest seven-day average', () => {
      expect(result.weight?.firstKg).toBeCloseTo(60.135, 6)
      expect(result.weight?.latest.averageKg).toBeCloseTo(62.34, 6)
      expect(result.weight?.changeKg).toBeCloseTo(2.205, 6)
      expect(result.weight?.kgPerWeek).toBeCloseTo(2.205 / (55 / 7), 6)
    })

    it('gives each lift its first and best value', () => {
      expect(result.lifts).toHaveLength(1)
      expect(result.lifts[0]?.first.value).toBe(45)
      expect(result.lifts[0]?.best.value).toBe(68)
      expect(result.lifts[0]?.change).toBeCloseTo(23 / 45, 6)
    })

    it('marks trained days and protein days in the grid', () => {
      expect(result.grid).toHaveLength(8)
      expect(result.grid[0]?.days.map(({ trained }) => trained)).toEqual([
        true,
        false,
        true,
        false,
        true,
        false,
        false,
      ])
      expect(result.grid[0]?.days[0]?.protein).toBe('missed')
      expect(result.grid[7]?.days[0]?.protein).toBe('met')
      expect(result.streakWeeks).toBe(8)
      expect(result.protein).toEqual({ loggedDays: 56, metDays: 27 })
    })

    it('counts a past day from 95% of the target and today from all of it', () => {
      const near = foodDays.map((food) => ({ ...food, proteinG: 114 }))
      const days = journey({ ...input, foodDays: near })?.grid.flatMap((week) => week.days)
      expect(days?.at(-2)?.protein).toBe('met')
      expect(days?.at(-1)).toMatchObject({ localDate: today, protein: 'missed' })
    })

    it('lists the milestones reached, newest first, and the closest next one', () => {
      const workoutOn = (offset: number) =>
        log.entries.find(({ workout }) => workout.localDate === addDays(dayOne, offset))?.workout.id
      const reached = milestones({ journey: result, entries: log.entries, phase: 'bulk', today })
      expect(reached.reached).toEqual([
        { kind: 'streak', weeks: 8, localDate: addDays(dayOne, 53), workoutId: workoutOn(53) },
        { kind: 'weightGain', kg: 2, localDate: addDays(dayOne, 51), workoutId: null },
        {
          kind: 'lift',
          exerciseId: bench.id,
          kg: 60,
          localDate: addDays(dayOne, 35),
          workoutId: workoutOn(35),
        },
        { kind: 'weightGain', kg: 1, localDate: addDays(dayOne, 29), workoutId: null },
        { kind: 'streak', weeks: 4, localDate: addDays(dayOne, 25), workoutId: workoutOn(25) },
        { kind: 'workouts', count: 10, localDate: addDays(dayOne, 21), workoutId: workoutOn(21) },
        {
          kind: 'lift',
          exerciseId: bench.id,
          kg: 50,
          localDate: addDays(dayOne, 11),
          workoutId: workoutOn(11),
        },
        { kind: 'firstWorkout', localDate: dayOne, workoutId: workoutOn(0) },
      ])
      expect(reached.next).toEqual({
        goal: { kind: 'workouts', count: 25 },
        remaining: 1,
        progress: 14 / 15,
      })
    })

    it('leaves out weight milestones outside a gaining phase', () => {
      const cut = milestones({ journey: result, entries: log.entries, phase: 'cut', today })
      expect(cut.reached.some(({ kind }) => kind === 'weightGain')).toBe(false)
    })
  })

  it('counts weigh-ins from a week before day one, and no change within a week', () => {
    const today = date('2026-11-25')
    const log = training([[today, 40]])
    const weights: DailyWeight[] = [
      { localDate: date('2026-11-10'), weightKg: 70 },
      { localDate: date('2026-11-20'), weightKg: 60 },
      { localDate: date('2026-11-25'), weightKg: 61 },
    ]
    const weight = journey({ ...empty(today), ...log, weights })?.weight
    expect(weight?.firstDate).toBe(date('2026-11-20'))
    expect(weight?.firstKg).toBe(60.5)
    expect(weight?.changeKg).toBeNull()
  })

  it('compares no weight until the 7-day average is shown', () => {
    const today = date('2026-11-25')
    const log = training([[date('2026-11-01'), 40]])
    const weights: DailyWeight[] = Array.from({ length: 4 }, (_, week) => ({
      localDate: addDays(date('2026-11-01'), 8 * week),
      weightKg: 60 + week,
    }))
    const weight = journey({ ...empty(today), ...log, weights })?.weight
    expect(weight).toMatchObject({ needed: 3, changeKg: null, kgPerWeek: null })
    expect(weight?.latest.weightKg).toBe(63)
  })

  it('marks days without a meal as unlogged once a target is set', () => {
    const today = date('2026-11-25')
    const log = training([[today, 40]])
    const result = journey({ ...empty(today), ...log, proteinTargetG: 120 })
    expect(result?.grid[0]?.days[2]?.protein).toBe('unlogged')
    expect(result?.protein).toEqual({ loggedDays: 0, metDays: 0 })
  })
})

describe('streakWeeks', () => {
  const week = (count: number) => ({ workouts: Array.from({ length: count }) })

  it('does not let the current week break the streak before it is full', () => {
    expect(streakWeeks([week(3), week(4), week(1)])).toBe(2)
    expect(streakWeeks([week(3), week(4), week(3)])).toBe(3)
  })

  it('starts again after a past week with too few workouts', () => {
    expect(streakWeeks([week(3), week(2), week(3), week(0)])).toBe(1)
    expect(streakWeeks([week(2)])).toBe(0)
  })
})
