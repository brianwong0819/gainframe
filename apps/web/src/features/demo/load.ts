import type { GainframeDb } from '../../db/schema'
import type { Locale } from '../../i18n/locale'

// The tables the sample fills. Each would hold the user's own records once
// they start, so the sample loads only while every one of them is empty.
const SAMPLE_TABLES = [
  'plans',
  'planDays',
  'planItems',
  'workouts',
  'workoutExercises',
  'workoutSets',
  'meals',
  'mealItems',
  'profiles',
  'bodyMetrics',
  'bodyMeasurements',
  'weightGoals',
  'weeklySummaries',
  'plateauAnalyses',
  'coachTurns',
] as const

/**
 * Whether this device can offer the sample: signed out and holding no
 * records of its own. A signed-in device may be about to download its
 * account, and the sample must never mix with real records.
 */
export async function canLoadDemo(db: GainframeDb): Promise<boolean> {
  return db.transaction('r', [...SAMPLE_TABLES, 'exercises', 'settings'], async () => {
    if ((await db.settings.get('authSession')) !== undefined) return false
    const counts = await Promise.all(
      [...SAMPLE_TABLES, 'exercises'].map((table) => db.table(table).count()),
    )
    return counts.every((count) => count === 0)
  })
}

/** When the sample was loaded, or null on a device holding the user's own records. */
export async function demoLoadedAt(db: GainframeDb): Promise<string | null> {
  return (await db.settings.get('demo'))?.value ?? null
}

/**
 * Writes the sample (`demoData`) in one transaction, with no outbox entries:
 * the sample is never backed up. Does nothing unless `canLoadDemo`. The user
 * leaves it through `clearAllData`, which also removes the `demo` mark.
 */
export async function loadDemo(
  db: GainframeDb,
  { now, timeZone, locale }: { now: Date; timeZone: string; locale: Locale },
): Promise<boolean> {
  // Imported on use: the sample and the plan templates it copies are only
  // needed after the tap, so the pages that import this module do not load
  // them. Outside the transaction, which ends at an await that is not Dexie's.
  const { demoData } = await import('./sample-data')
  return db.transaction('rw', [...SAMPLE_TABLES, 'exercises', 'settings'], async () => {
    if (!(await canLoadDemo(db))) return false
    const data = demoData({ now, timeZone, locale })
    for (const table of SAMPLE_TABLES) await db.table(table).bulkAdd(data[table])
    await db.settings.put({ key: 'demo', value: now.toISOString() })
    return true
  })
}
