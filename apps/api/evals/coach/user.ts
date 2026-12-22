// The fixed user of `pnpm eval:coach` (M6-05): eight weeks of logs that the
// coach's data tools read, so the eval can ask about a user's own data and
// check the figures in each answer against it. The story, on "today"
// (Wednesday 2 December 2026, Kuala Lumpur):
// - an Upper / Lower plan, Upper on Mondays and Lower on Thursdays from
//   12 October; the last workout was Upper on 30 November, so Lower is next;
// - every workout starts at 18:00, but the user corrected their usual start
//   time to 19:30 ("What it knows about you", M9-02);
// - bench press up 2.5 kg a week to 70 kg × 8 on 9 November, then below it
//   for three workouts (a plateau of three weeks);
// - back squat up 5 kg a week, from 60 kg × 5 to 90 kg × 5 on 26 November;
// - never a deadlift;
// - bulking, with targets of 130 g protein and 2,900 kcal; for the last two
//   weeks 95 g and 2,500 kcal a day, and one 30 g meal so far today;
// - a weigh-in every third day, about 0.1 kg a week up from 60 kg, under the
//   bulk's target rate.
import { randomBytes } from 'node:crypto'

import {
  addDays,
  BUILT_IN_EXERCISES,
  type LocalDate,
  localDateSchema,
  uuidv7,
} from '@gainframe/shared'

import { deleteUserRows } from '../../src/account/delete.ts'
import type { Database } from '../../src/db/client.ts'
import {
  bodyMetrics,
  factCorrections,
  mealItems,
  meals,
  planDays,
  planItems,
  plans,
  profiles,
  workoutExercises,
  workouts,
  workoutSets,
} from '../../src/db/schema.ts'

// The eval writes its user only to a database on the same computer.
export function isLocalDatabase(databaseUrl: string): boolean {
  return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(databaseUrl).hostname)
}

export const EVAL_USER_ID = 'eval-coach-user'
export const EVAL_TODAY = localDateSchema.parse('2026-12-02')
const FIRST_DAY = localDateSchema.parse('2026-10-12')
const CREATED_AT = '2026-10-12T00:00:00.000Z'

const builtIn = (nameEn: string) => {
  const found = BUILT_IN_EXERCISES.find((exercise) => exercise.nameEn === nameEn)
  if (found === undefined) throw new Error(`No built-in exercise ${nameEn}`)
  return found
}
const bench = builtIn('Barbell bench press')
const row = builtIn('Barbell row')
const squat = builtIn('Back squat')
const legPress = builtIn('Leg press')

type Lift = readonly [weightKg: number, reps: number]

// Working weight in kg and reps of each Upper and Lower workout, by week from
// FIRST_DAY; every working set of a workout is the same.
const UPPER = {
  bench: [
    [60, 8],
    [62.5, 8],
    [65, 8],
    [67.5, 8],
    [70, 8],
    [70, 6],
    [70, 7],
    [67.5, 8],
  ],
  row: [50, 52.5, 52.5, 55, 55, 57.5, 57.5, 60].map((kg): Lift => [kg, 10]),
} as const
const LOWER = {
  squat: [60, 65, 70, 75, 80, 85, 90].map((kg): Lift => [kg, 5]),
  legPress: [100, 110, 120, 120, 130, 130, 140].map((kg): Lift => [kg, 12]),
} as const
const WORKING_SETS = 3

// Protein g and kcal of each meal on a full day, and of today's one meal.
const DAY_MEALS = [
  { mealType: 'breakfast', proteinG: 30, kcal: 700 },
  { mealType: 'lunch', proteinG: 35, kcal: 900 },
  { mealType: 'dinner', proteinG: 30, kcal: 900 },
] as const
const FOOD_DAYS = 14

const id = () => uuidv7(Date.parse(CREATED_AT), randomBytes(10))
/** The days from the first log to today: the days an answer may name. */
export function evalUserDates(): Set<LocalDate> {
  const dates = new Set<LocalDate>()
  for (let day = FIRST_DAY; day <= EVAL_TODAY; day = addDays(day, 1)) dates.add(day)
  return dates
}

/**
 * Replaces the rows of `userId`, the eval's own user unless a test names
 * another, with the story above. No other user is touched.
 */
export async function seedEvalUser(db: Database, userId = EVAL_USER_ID): Promise<void> {
  await deleteUserRows(db, userId, new Date())
  const base = () => ({
    id: id(),
    userId,
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    deletedAt: null,
    serverVersion: 1,
  })

  const plan = { ...base(), name: 'Upper / Lower', activatedAt: CREATED_AT }
  const upper = { ...base(), planId: plan.id, name: 'Upper', position: 0 }
  const lower = { ...base(), planId: plan.id, name: 'Lower', position: 1 }
  await db.insert(plans).values(plan)
  await db.insert(planDays).values([upper, lower])
  const item = (
    planDayId: string,
    exerciseId: string,
    position: number,
    reps: [number, number],
  ) => ({
    ...base(),
    planId: plan.id,
    planDayId,
    exerciseId,
    position,
    targetSets: WORKING_SETS,
    repsMin: reps[0],
    repsMax: reps[1],
    restS: null,
    supersetGroup: null,
    note: null,
  })
  await db
    .insert(planItems)
    .values([
      item(upper.id, bench.id, 0, [6, 8]),
      item(upper.id, row.id, 1, [8, 10]),
      item(lower.id, squat.id, 0, [5, 8]),
      item(lower.id, legPress.id, 1, [10, 12]),
    ])

  const logWorkout = async (localDate: LocalDate, planDayId: string, lifts: [string, Lift][]) => {
    const workout = {
      ...base(),
      startedAt: `${localDate}T10:00:00.000Z`,
      endedAt: `${localDate}T11:00:00.000Z`,
      planDayId,
      localDate,
    }
    await db.insert(workouts).values(workout)
    for (const [position, [exerciseId, [weightKg, reps]]] of lifts.entries()) {
      const slot = { ...base(), workoutId: workout.id, exerciseId, position }
      await db.insert(workoutExercises).values(slot)
      await db.insert(workoutSets).values(
        Array.from({ length: WORKING_SETS }, (_, index) => ({
          ...base(),
          workoutExerciseId: slot.id,
          workoutId: workout.id,
          exerciseId,
          position: index,
          kind: 'working' as const,
          weightKg,
          reps,
          completedAt: `${localDate}T10:${String(10 + index * 5)}:00.000Z`,
        })),
      )
    }
  }
  for (const [week, benchSet] of UPPER.bench.entries()) {
    const rowSet = UPPER.row[week]
    if (rowSet === undefined) throw new Error('Upper weeks differ in length')
    await logWorkout(addDays(FIRST_DAY, week * 7), upper.id, [
      [bench.id, benchSet],
      [row.id, rowSet],
    ])
  }
  for (const [week, squatSet] of LOWER.squat.entries()) {
    const pressSet = LOWER.legPress[week]
    if (pressSet === undefined) throw new Error('Lower weeks differ in length')
    await logWorkout(addDays(FIRST_DAY, week * 7 + 3), lower.id, [
      [squat.id, squatSet],
      [legPress.id, pressSet],
    ])
  }

  await db.insert(factCorrections).values({
    ...base(),
    correction: { fact: 'startTime', hour: 19, minute: 30 },
  })

  await db.insert(profiles).values({
    ...base(),
    proteinMode: 'fixed',
    proteinValue: 130,
    kcalTarget: 2900,
    phase: 'bulk',
    timeZone: 'Asia/Kuala_Lumpur',
  })

  for (let day = FIRST_DAY, index = 0; day < EVAL_TODAY; day = addDays(day, 3), index++) {
    await db.insert(bodyMetrics).values({
      ...base(),
      measuredAt: `${day}T00:00:00.000Z`,
      localDate: day,
      weightKg: Math.round((60 + index * 0.04) * 100) / 100,
      source: 'manual',
    })
  }

  for (let back = FOOD_DAYS; back >= 0; back--) {
    const localDate = addDays(EVAL_TODAY, -back)
    for (const [position, meal] of DAY_MEALS.entries()) {
      if (back === 0 && position > 0) break
      const eaten = {
        ...base(),
        eatenAt: `${localDate}T0${String(1 + position * 4)}:00:00.000Z`,
        localDate,
        mealType: meal.mealType,
      }
      await db.insert(meals).values(eaten)
      await db.insert(mealItems).values({
        ...base(),
        mealId: eaten.id,
        position: 0,
        name: 'Chicken rice',
        grams: 400,
        proteinG: meal.proteinG,
        kcal: meal.kcal,
        source: 'manual',
      })
    }
  }
}
