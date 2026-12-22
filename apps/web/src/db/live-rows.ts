import type { WorkoutSet } from '@gainframe/shared'
import type { Table } from 'dexie'

import type { GainframeDb } from './schema'

/**
 * A whole table's rows that are not deleted. The rows are read in one request
 * and filtered here: Dexie's own `filter` walks a cursor, one event per row,
 * which took most of Progress's load time on a two-year log (L-092). A live
 * query that needs several tables starts all its reads together in
 * `Promise.all`; one started after awaiting this is not observed (L-026).
 */
export async function liveRows<T extends { deletedAt: string | null }>(
  table: Table<T, string>,
): Promise<T[]> {
  return (await table.toArray()).filter(({ deletedAt }) => deletedAt === null)
}

/** Every completed set that is not deleted. */
export async function completedSets(db: GainframeDb): Promise<WorkoutSet[]> {
  return (await liveRows(db.workoutSets)).filter(({ completedAt }) => completedAt !== null)
}
