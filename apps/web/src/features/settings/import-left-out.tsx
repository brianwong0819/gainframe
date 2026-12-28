import type { SyncedTableName } from '@gainframe/shared'
import { useTranslations } from 'next-intl'

import type { LeftOut } from '@/db/import'

// What a record of each table is called for the user.
const KINDS = {
  exercises: 'exercises',
  plans: 'plans',
  planDays: 'planParts',
  planItems: 'planParts',
  workouts: 'workouts',
  workoutExercises: 'workoutExercises',
  workoutSets: 'workoutSets',
  meals: 'meals',
  mealItems: 'mealItems',
  foods: 'foods',
  bodyMetrics: 'weighIns',
  bodyMeasurements: 'measurements',
  profiles: 'settings',
  exerciseUnits: 'settings',
  weightSteps: 'settings',
  dismissals: 'settings',
  progressionSettings: 'settings',
  factCorrections: 'settings',
  lighterWeeks: 'settings',
  exerciseBars: 'settings',
  weightGoals: 'settings',
} as const satisfies Record<SyncedTableName, string>

// The records of a file that cannot be imported, by kind; nothing when all can.
export function ImportLeftOut({ leftOut }: { leftOut: readonly LeftOut[] }) {
  const t = useTranslations('dataBackup')
  if (leftOut.length === 0) return null
  const counts = new Map<(typeof KINDS)[SyncedTableName], number>()
  for (const { table, count } of leftOut) {
    counts.set(KINDS[table], (counts.get(KINDS[table]) ?? 0) + count)
  }
  const total = leftOut.reduce((sum, { count }) => sum + count, 0)
  return (
    <div className="flex flex-col gap-4" data-testid="import-left-out">
      <p className="text-body font-semibold text-ink">{t('importLeftOut', { count: total })}</p>
      <p className="text-label text-ink-2">
        {[...counts].map(([kind, count]) => t(`importLeftOutKind.${kind}`, { count })).join(' · ')}
      </p>
      <p className="text-label text-ink-2">{t('importLeftOutHint')}</p>
    </div>
  )
}
