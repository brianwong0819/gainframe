import {
  bodyMeasurementSchema,
  bodyMetricSchema,
  BUILT_IN_EXERCISES,
  dismissalSchema,
  exerciseSchema,
  exerciseBarSchema,
  exerciseUnitSchema,
  factCorrectionSchema,
  foodSchema,
  lighterWeekSchema,
  mealItemSchema,
  mealSchema,
  planDaySchema,
  planItemSchema,
  planSchema,
  profileSchema,
  type SyncedTableName,
  progressionSettingSchema,
  weightGoalSchema,
  weightStepSchema,
  workoutExerciseSchema,
  workoutSchema,
  workoutSetSchema,
} from '@gainframe/shared'
import { z } from 'zod'

import { EXPORT_FORMAT, EXPORT_FORMAT_VERSION } from './export'
import type { GainframeDb } from './schema'

// Reads a row from an older export with `defaults` for the fields it lacks.
function withDefaults<T extends z.ZodType>(defaults: Record<string, unknown>, schema: T) {
  return z.preprocess(
    (row) => (typeof row === 'object' && row !== null ? { ...defaults, ...row } : row),
    schema,
  )
}

// One table of a file. `leftOut` counts the rows that are not imported, and
// `issues` names the fields that failed, never their values.
interface FileTable<Row> {
  rows: Row[]
  leftOut: number
  issues: string[]
}

// Checks a table row by row, so one row the app cannot read does not cost the others.
function tableOf<T extends z.ZodType>(rowSchema: T) {
  return z.array(z.unknown()).transform((rows) => {
    const table: FileTable<z.infer<T>> = { rows: [], leftOut: 0, issues: [] }
    for (const row of rows) {
      const parsed = rowSchema.safeParse(row)
      if (parsed.success) {
        table.rows.push(parsed.data)
      } else {
        table.leftOut += 1
        table.issues.push(...parsed.error.issues.map((issue) => issue.path.join('.')))
      }
    }
    return table
  })
}

// The synced tables of an export file (db/export.ts). Exercises come first: the
// outbox is pushed in this order, and the server accepts a row that refers to a
// custom exercise only once it holds that exercise. The file's device settings
// are not read: they belong to the device that wrote it.
const fileTablesSchema = z.object({
  // A file exported before database version 25 has exercises without cues,
  // and before version 26 without a log type.
  exercises: tableOf(withDefaults({ cues: null, logType: 'weight_reps' }, exerciseSchema)),
  plans: tableOf(planSchema),
  planDays: tableOf(planDaySchema),
  planItems: tableOf(planItemSchema),
  workouts: tableOf(workoutSchema),
  workoutExercises: tableOf(workoutExerciseSchema),
  // A file exported before database version 26 has sets without time,
  // distance, level or energy, and before version 27 without heart rate,
  // incline or floors.
  workoutSets: tableOf(
    withDefaults(
      {
        durationS: null,
        distanceM: null,
        level: null,
        energyKcal: null,
        avgHeartRateBpm: null,
        inclinePct: null,
        floors: null,
      },
      workoutSetSchema,
    ),
  ),
  meals: tableOf(mealSchema),
  mealItems: tableOf(mealItemSchema),
  // A file exported before database version 19 has profiles without a time
  // zone or the time the energy target was set.
  profiles: tableOf(
    profileSchema.extend({
      timeZone: profileSchema.shape.timeZone.default(null),
      kcalTargetSetAt: profileSchema.shape.kcalTargetSetAt.default(null),
    }),
  ),
  bodyMetrics: tableOf(bodyMetricSchema),
  foods: tableOf(foodSchema),
  exerciseUnits: tableOf(exerciseUnitSchema),
  // A file exported before the weight steps (database version 18) has none.
  weightSteps: tableOf(weightStepSchema).prefault([]),
  // A file exported before the dismissals (database version 20) has none, and
  // before version 32 they name no exercise.
  dismissals: tableOf(withDefaults({ exerciseId: null }, dismissalSchema)).prefault([]),
  // A file exported before the progression setting (database version 24) has none.
  progressionSettings: tableOf(progressionSettingSchema).prefault([]),
  // A file exported before the fact corrections (database version 28) has none.
  factCorrections: tableOf(factCorrectionSchema).prefault([]),
  // A file exported before the body measurements (database version 29) has none.
  bodyMeasurements: tableOf(bodyMeasurementSchema).prefault([]),
  // A file exported before the lighter weeks (database version 30) has none.
  lighterWeeks: tableOf(lighterWeekSchema).prefault([]),
  // A file exported before the bar weights (database version 31) has none.
  exerciseBars: tableOf(exerciseBarSchema).prefault([]),
  // A file exported before the goal weight (database version 35) has none.
  weightGoals: tableOf(weightGoalSchema).prefault([]),
})

const exportFileSchema = z.object({
  format: z.literal(EXPORT_FORMAT),
  formatVersion: z.literal(EXPORT_FORMAT_VERSION),
  databaseVersion: z.int(),
  exportedAt: z.iso.datetime(),
  tables: fileTablesSchema,
})

export type ExportFile = z.infer<typeof exportFileSchema>

type FileRow = ExportFile['tables'][SyncedTableName]['rows'][number]

const IMPORTED_TABLES = fileTablesSchema.keyof().options

const live = (row: { deletedAt: string | null }) => row.deletedAt === null

export interface LeftOut {
  table: SyncedTableName
  count: number
}

/**
 * What a file holds and what importing it would change. `changes` counts the
 * rows that are not on this device or are newer in the file; the others are
 * left as they are. `leftOut` names the tables with rows that cannot be
 * imported, for the user; `issues` the fields that failed, for the error log.
 */
export interface ImportPreview {
  file: ExportFile
  workouts: number
  plans: number
  exercises: number
  meals: number
  weighIns: number
  changes: number
  leftOut: LeftOut[]
  issues: string[]
}

// notExport: not JSON, or not a Gainframe export. newerApp: written by a newer
// database version than this app's, which this app may not read correctly.
// invalid: a Gainframe export that is damaged, or without one readable row.
export type ImportCheck =
  { status: 'ready'; preview: ImportPreview } | { status: 'notExport' | 'newerApp' | 'invalid' }

const headerSchema = z.object({ format: z.literal(EXPORT_FORMAT), databaseVersion: z.int() })

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

const builtInIds: ReadonlySet<string> = new Set(BUILT_IN_EXERCISES.map(({ id }) => id))

// Leaves out the rows that belong to a left-out row this device does not hold
// either: sets without their workout would count in totals no page explains,
// and the account refuses a row whose exercise it does not know. Parents come
// before their children, so a left-out workout takes its exercises and sets.
async function leaveOutOrphans(db: GainframeDb, tables: ExportFile['tables']): Promise<void> {
  async function holds(table: SyncedTableName): Promise<(id: string) => boolean> {
    if (tables[table].leftOut === 0) return () => true
    const rows: FileRow[] = tables[table].rows
    const onDevice = await db.table<FileRow, string>(table).toCollection().primaryKeys()
    const ids = new Set([...rows.map(({ id }) => id), ...onDevice])
    return (id) => ids.has(id)
  }
  function keep<Row>(table: FileTable<Row>, belongs: (row: Row) => boolean) {
    const kept = table.rows.filter(belongs)
    table.leftOut += table.rows.length - kept.length
    table.rows = kept
  }

  const holdsCustom = await holds('exercises')
  const holdsExercise = (id: string) => builtInIds.has(id) || holdsCustom(id)
  const holdsPlan = await holds('plans')
  keep(tables.planDays, (row) => holdsPlan(row.planId))
  const holdsDay = await holds('planDays')
  keep(tables.planItems, (row) => holdsDay(row.planDayId) && holdsExercise(row.exerciseId))
  const holdsWorkout = await holds('workouts')
  keep(
    tables.workoutExercises,
    (row) => holdsWorkout(row.workoutId) && holdsExercise(row.exerciseId),
  )
  const holdsSlot = await holds('workoutExercises')
  keep(
    tables.workoutSets,
    (row) => holdsSlot(row.workoutExerciseId) && holdsExercise(row.exerciseId),
  )
  const holdsMeal = await holds('meals')
  keep(tables.mealItems, (row) => holdsMeal(row.mealId))
  keep(tables.exerciseUnits, (row) => holdsExercise(row.exerciseId))
  keep(tables.exerciseBars, (row) => holdsExercise(row.exerciseId))
  keep(tables.dismissals, (row) => row.exerciseId === null || holdsExercise(row.exerciseId))
}

/**
 * Checks a whole file before anything is written, and counts what it would
 * change and what it has to leave out.
 */
export async function checkImport(db: GainframeDb, text: string): Promise<ImportCheck> {
  const json = parseJson(text)
  const header = headerSchema.safeParse(json)
  if (!header.success) return { status: 'notExport' }
  if (header.data.databaseVersion > db.verno) return { status: 'newerApp' }
  const parsed = exportFileSchema.safeParse(json)
  if (!parsed.success) return { status: 'invalid' }
  const file = parsed.data
  const changes = await db.transaction('r', [...IMPORTED_TABLES], async () => {
    await leaveOutOrphans(db, file.tables)
    let count = 0
    for (const table of IMPORTED_TABLES) count += (await changedRows(db, table, file)).length
    return count
  })
  const { tables } = file
  const leftOut = IMPORTED_TABLES.map((table) => ({ table, count: tables[table].leftOut })).filter(
    ({ count }) => count > 0,
  )
  if (leftOut.length > 0 && IMPORTED_TABLES.every((table) => tables[table].rows.length === 0)) {
    return { status: 'invalid' }
  }
  return {
    status: 'ready',
    preview: {
      file,
      workouts: tables.workouts.rows.filter(live).length,
      plans: tables.plans.rows.filter(live).length,
      exercises: tables.exercises.rows.filter(live).length,
      meals: tables.meals.rows.filter(live).length,
      weighIns: tables.bodyMetrics.rows.filter(live).length,
      changes,
      leftOut,
      issues: IMPORTED_TABLES.flatMap((table) =>
        [...new Set(tables[table].issues)].map((field) => `${table}.${field}`),
      ),
    },
  }
}

// The file's rows of one table that this device lacks or holds an older
// version of. Last writer wins on `updatedAt`, as in a pull (ADR-0003).
async function changedRows(
  db: GainframeDb,
  table: SyncedTableName,
  file: ExportFile,
): Promise<FileRow[]> {
  const rows: FileRow[] = file.tables[table].rows
  const local = await db.table<FileRow, string>(table).bulkGet(rows.map((row) => row.id))
  return rows.filter((row, index) => {
    const current = local[index]
    return current === undefined || Date.parse(row.updatedAt) > Date.parse(current.updatedAt)
  })
}

/**
 * Writes the file's new and newer rows, each with an outbox entry, in one
 * transaction: a failure leaves the device as it was. A row keeps its ID and
 * `updatedAt`, so importing the same file again changes nothing, but loses its
 * `userId`: the file may come from another account or environment, and the
 * next push files the row under the signed-in account (M2-06). Returns the
 * number of rows written.
 */
export async function importData(db: GainframeDb, file: ExportFile): Promise<number> {
  return db.transaction('rw', [...IMPORTED_TABLES, 'outbox'], async () => {
    let count = 0
    for (const table of IMPORTED_TABLES) {
      const rows = await changedRows(db, table, file)
      await db.table<FileRow, string>(table).bulkPut(rows.map((row) => ({ ...row, userId: null })))
      await db.outbox.bulkAdd(rows.map((row) => ({ table, rowId: row.id })))
      count += rows.length
    }
    return count
  })
}
