import { isLive, type SyncedTableName, syncedTableNameSchema } from '@gainframe/shared'

import type { GainframeDb } from './schema'

export interface TableSummary {
  table: SyncedTableName
  live: number
  deleted: number
}

export interface DatabaseSummary {
  tables: TableSummary[]
  outbox: number
  latestWorkoutId: string | null
}

// Row counts for the dev database page; Diagnostics (M1-11) will show the same.
export async function summarize(db: GainframeDb): Promise<DatabaseSummary> {
  const tables = await Promise.all(
    syncedTableNameSchema.options.map(async (table) => {
      const rows = db.table<{ deletedAt: string | null }, string>(table)
      const total = await rows.count()
      const deleted = await rows.filter((row) => !isLive(row)).count()
      return { table, live: total - deleted, deleted }
    }),
  )
  const latest = await db.workouts.orderBy('startedAt').reverse().filter(isLive).first()
  return { tables, outbox: await db.outbox.count(), latestWorkoutId: latest?.id ?? null }
}
