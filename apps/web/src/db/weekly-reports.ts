import { lighterReportWeek, type WeeklySummaryRow } from '@gainframe/shared'

import type { GainframeDb } from './schema'

export interface StoredReport {
  row: WeeklySummaryRow
  // The week was a lighter one (M9-10), for which the server writes no text.
  lighter: boolean
}

/** The weekly reports the server stored (M5-06), newest first. */
export async function weeklyReports(db: GainframeDb): Promise<StoredReport[]> {
  const rows = await db.weeklySummaries.orderBy('weekStart').reverse().toArray()
  const lighterWeeks = await db.lighterWeeks.toArray()
  const workouts = lighterWeeks.length === 0 ? [] : await db.workouts.toArray()
  return rows
    .filter(({ deletedAt }) => deletedAt === null)
    .map((row) => ({ row, lighter: lighterReportWeek(lighterWeeks, workouts, row.weekStart) }))
}
