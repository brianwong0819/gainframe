'use client'

import { hasClock } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useMemo } from 'react'

import { db } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'
import { loadWorkoutSummary } from '@/db/workout-summary'
import { formatDay, formatTime } from '@/features/history/dates'
import { PastWorkout } from '@/features/history/past-workout'
import { PageHeader } from '@/ui/page-header'
import { useIdFromHash } from '@/ui/use-id-from-hash'

// One finished workout from history, at /workout/past#<id>: the same summary
// the finish screen shows, under the plan day and the date, with every set
// open to editing (`PastWorkout`).
export default function PastWorkoutPage() {
  const t = useTranslations('history')
  const tSummary = useTranslations('summary')
  const locale = useLocale()
  const workoutId = useIdFromHash()
  const query = useMemo(
    () => () =>
      workoutId === null || workoutId === undefined
        ? Promise.resolve(null)
        : loadWorkoutSummary(db, workoutId),
    [workoutId],
  )
  const state = useLiveQuery(query)
  return (
    <main className="flex flex-col gap-20">
      <PageHeader
        back={{ href: '/workout/history', label: t('title') }}
        title={state ? (state.dayName ?? t('untitled')) : t('title')}
        line={
          state
            ? t('when', {
                date: formatDay(state.workout.localDate, locale),
                time: hasClock(state.workout)
                  ? formatTime(state.workout.startedAt, locale)
                  : t('noClock'),
              })
            : undefined
        }
      >
        {state && state.summary.setsDone > 0 && (
          <p className="text-label text-ink-3">{t('editHint')}</p>
        )}
      </PageHeader>
      {workoutId !== undefined && state && <PastWorkout state={state} />}
      {workoutId !== undefined && state === null && (
        <p className="text-body text-ink-2">{tSummary('missing')}</p>
      )}
    </main>
  )
}
