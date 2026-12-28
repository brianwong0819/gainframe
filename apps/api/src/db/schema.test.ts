import {
  bodyMeasurementSchema,
  bodyMetricSchema,
  dismissalSchema,
  factCorrectionSchema,
  exerciseBarSchema,
  exerciseSchema,
  exerciseUnitSchema,
  foodSchema,
  lighterWeekSchema,
  mealItemSchema,
  mealSchema,
  planDaySchema,
  planItemSchema,
  planSchema,
  plateauAnalysisRowSchema,
  weeklySummaryRowSchema,
  profileSchema,
  progressionSettingSchema,
  weightGoalSchema,
  weightStepSchema,
  workoutExerciseSchema,
  workoutSchema,
  workoutSetSchema,
} from '@gainframe/shared'
import { type Column, getTableColumns } from 'drizzle-orm'
import type { PgTable } from 'drizzle-orm/pg-core'
import { describe, expect, it } from 'vitest'
import type { ZodObject } from 'zod'

import { pulledTables } from './schema.ts'

// The row schema each server table mirrors (ADR-0003).
const mirrors = [
  { name: 'exercises', table: pulledTables.exercises, schema: exerciseSchema },
  { name: 'plans', table: pulledTables.plans, schema: planSchema },
  { name: 'planDays', table: pulledTables.planDays, schema: planDaySchema },
  { name: 'planItems', table: pulledTables.planItems, schema: planItemSchema },
  { name: 'workouts', table: pulledTables.workouts, schema: workoutSchema },
  {
    name: 'workoutExercises',
    table: pulledTables.workoutExercises,
    schema: workoutExerciseSchema,
  },
  { name: 'workoutSets', table: pulledTables.workoutSets, schema: workoutSetSchema },
  { name: 'meals', table: pulledTables.meals, schema: mealSchema },
  { name: 'mealItems', table: pulledTables.mealItems, schema: mealItemSchema },
  { name: 'profiles', table: pulledTables.profiles, schema: profileSchema },
  { name: 'bodyMetrics', table: pulledTables.bodyMetrics, schema: bodyMetricSchema },
  { name: 'foods', table: pulledTables.foods, schema: foodSchema },
  {
    name: 'exerciseUnits',
    table: pulledTables.exerciseUnits,
    schema: exerciseUnitSchema,
  },
  { name: 'weightSteps', table: pulledTables.weightSteps, schema: weightStepSchema },
  { name: 'dismissals', table: pulledTables.dismissals, schema: dismissalSchema },
  {
    name: 'progressionSettings',
    table: pulledTables.progressionSettings,
    schema: progressionSettingSchema,
  },
  {
    name: 'factCorrections',
    table: pulledTables.factCorrections,
    schema: factCorrectionSchema,
  },
  {
    name: 'bodyMeasurements',
    table: pulledTables.bodyMeasurements,
    schema: bodyMeasurementSchema,
  },
  {
    name: 'lighterWeeks',
    table: pulledTables.lighterWeeks,
    schema: lighterWeekSchema,
  },
  { name: 'exerciseBars', table: pulledTables.exerciseBars, schema: exerciseBarSchema },
  { name: 'weightGoals', table: pulledTables.weightGoals, schema: weightGoalSchema },
  {
    name: 'plateauAnalyses',
    table: pulledTables.plateauAnalyses,
    schema: plateauAnalysisRowSchema,
  },
  {
    name: 'weeklySummaries',
    table: pulledTables.weeklySummaries,
    schema: weeklySummaryRowSchema,
  },
] satisfies { name: keyof typeof pulledTables; table: PgTable; schema: ZodObject }[]

const snakeCase = (key: string) => key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)

describe('server schema', () => {
  it.each(mirrors)(
    '$name names the same fields as its shared row schema, plus server_version',
    ({ table, schema }) => {
      const columns = Object.keys(getTableColumns(table))
      expect(columns.sort()).toEqual([...Object.keys(schema.shape), 'serverVersion'].sort())
    },
  )

  it.each(mirrors)('$name stores each field in its snake_case column', ({ table }) => {
    const columns: Record<string, Column> = getTableColumns(table)
    for (const [key, column] of Object.entries(columns)) {
      expect(column.name).toBe(snakeCase(key))
    }
  })

  it('checks every pulled table', () => {
    expect(mirrors.map(({ name }) => name).sort()).toEqual(Object.keys(pulledTables).sort())
  })
})
