import {
  addDays,
  bodyMeasurementSchema,
  bodyMetricSchema,
  dailyWeights,
  exerciseMuscles,
  exerciseSchema,
  exerciseUnitSchema,
  type LocalDate,
  latestWeightSteps,
  lighterWeekSchema,
  mainMealCount,
  type MealDay,
  type MealType,
  mealTypeSchema,
  type NutritionTotals,
  profileSchema,
  type TrainingLog,
  type WeightUnit,
  weightStepSchema,
  workoutExerciseSchema,
  workoutSchema,
  workoutSetSchema,
} from '@gainframe/shared'
import { and, desc, eq, gte, isNotNull, isNull, lte, sql } from 'drizzle-orm'
import { z } from 'zod'

import type { Database } from '../db/client.ts'
import {
  bodyMeasurements,
  bodyMetrics,
  exercises,
  exerciseUnits,
  lighterWeeks,
  mealItems,
  meals,
  profiles,
  weightSteps,
  workoutExercises,
  workouts,
  workoutSets,
} from '../db/schema.ts'

// What the server jobs (plateau analysis, weekly report) read of one user's
// synced rows, parsed with the shared schemas so they compute what the
// device computes.

export const live = <T extends { deletedAt: string | null }>(rows: T[]) =>
  rows.filter((row) => row.deletedAt === null)

// The user's training log as the device holds it, parsed with the shared
// schemas, and the latest profile.
export async function readUser(db: Database, userId: string) {
  const [workoutRows, setRows, slotRows, customRows, unitRows, stepRows, weekRows, profileRows] =
    await Promise.all([
      db.select().from(workouts).where(eq(workouts.userId, userId)),
      db
        .select()
        .from(workoutSets)
        .where(and(eq(workoutSets.userId, userId), isNotNull(workoutSets.completedAt))),
      db.select().from(workoutExercises).where(eq(workoutExercises.userId, userId)),
      db.select().from(exercises).where(eq(exercises.userId, userId)),
      db.select().from(exerciseUnits).where(eq(exerciseUnits.userId, userId)),
      db.select().from(weightSteps).where(eq(weightSteps.userId, userId)),
      db.select().from(lighterWeeks).where(eq(lighterWeeks.userId, userId)),
      db
        .select()
        .from(profiles)
        .where(and(eq(profiles.userId, userId), isNull(profiles.deletedAt)))
        .orderBy(desc(profiles.updatedAt))
        .limit(1),
    ])
  const custom = z.array(exerciseSchema).parse(customRows)
  const units = new Map<string, WeightUnit>()
  const latestUnit = new Map<string, { updatedAt: string; weightUnit: WeightUnit }>()
  for (const row of live(z.array(exerciseUnitSchema).parse(unitRows))) {
    const kept = latestUnit.get(row.exerciseId)
    if (kept === undefined || row.updatedAt > kept.updatedAt) latestUnit.set(row.exerciseId, row)
  }
  for (const [exerciseId, { weightUnit }] of latestUnit) {
    if (weightUnit !== 'kg') units.set(exerciseId, weightUnit)
  }
  const log: TrainingLog = {
    workouts: live(z.array(workoutSchema).parse(workoutRows)),
    sets: live(z.array(workoutSetSchema).parse(setRows)),
    slots: live(z.array(workoutExerciseSchema).parse(slotRows)),
    muscles: exerciseMuscles(custom),
    units,
    steps: latestWeightSteps(z.array(weightStepSchema).parse(stepRows)),
    lighterWeeks: live(z.array(lighterWeekSchema).parse(weekRows)),
  }
  const profile = profileRows[0] === undefined ? null : profileSchema.parse(profileRows[0])
  return { log, custom, profile }
}

// Each day of `from` to `to`, oldest first: its protein, energy, meals and main
// meals, as the device's `intakeByDay` reads them.
export async function readFoodDays(
  db: Database,
  userId: string,
  from: LocalDate,
  to: LocalDate,
): Promise<(NutritionTotals & MealDay)[]> {
  const rows = await db
    .select({
      localDate: meals.localDate,
      mealType: meals.mealType,
      proteinG: sql<string>`coalesce(sum(${mealItems.proteinG}), 0)`,
      kcal: sql<string>`coalesce(sum(${mealItems.kcal}), 0)`,
    })
    .from(meals)
    .leftJoin(
      mealItems,
      and(
        eq(mealItems.mealId, meals.id),
        eq(mealItems.userId, userId),
        isNull(mealItems.deletedAt),
      ),
    )
    .where(
      and(
        eq(meals.userId, userId),
        isNull(meals.deletedAt),
        gte(meals.localDate, from),
        lte(meals.localDate, to),
      ),
    )
    .groupBy(meals.localDate, meals.id)
  const days = new Map<string, NutritionTotals & { types: MealType[] }>()
  for (const row of rows) {
    const day = days.get(row.localDate) ?? { proteinG: 0, kcal: 0, types: [] }
    days.set(row.localDate, {
      proteinG: day.proteinG + Number(row.proteinG),
      kcal: day.kcal + Number(row.kcal),
      types: [...day.types, mealTypeSchema.parse(row.mealType)],
    })
  }
  const result: (NutritionTotals & MealDay)[] = []
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const { proteinG, kcal, types } = days.get(day) ?? { proteinG: 0, kcal: 0, types: [] }
    result.push({ proteinG, kcal, meals: types.length, mainMeals: mainMealCount(types) })
  }
  return result
}

// The user's weigh-ins as one weight a day, oldest first.
export async function readWeights(db: Database, userId: string) {
  const rows = await db.select().from(bodyMetrics).where(eq(bodyMetrics.userId, userId))
  return dailyWeights(live(z.array(bodyMetricSchema).parse(rows)))
}

// The user's tape measurements, deleted ones included: `measurementHistory`,
// which every reader goes through, leaves those out.
export async function readMeasurements(db: Database, userId: string) {
  const rows = await db.select().from(bodyMeasurements).where(eq(bodyMeasurements.userId, userId))
  return z.array(bodyMeasurementSchema).parse(rows)
}
