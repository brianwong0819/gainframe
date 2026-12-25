'use client'

import { hasClock } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useMemo } from 'react'

import { db } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'
import { loadWorkoutSummary } from '@/db/workout-summary'
import { formatDay, formatTime } from '@/features/history/dates'
import { PastWorkout } from '@/features/history/past-workout'
import { NO_BREAK_SPACE } from '@/ui/no-break-space'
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
      workoutId === undefined
        ? Promise.resolve(undefined)
        : Promise.resolve(workoutId === null ? null : loadWorkoutSummary(db, workoutId)).then(
            (state) => ({ id: workoutId, state }),
          ),
    [workoutId],
  )
  const read = useLiveQuery(query)
  // Undefined until this workout is read: the last answer may be for another id.
  const state = read?.id === workoutId ? read?.state : undefined
  return (
    <main className="flex flex-col gap-20">
      <PageHeader
        back={{ href: '/workout/history', label: t('title') }}
        // A blank title until the name is read, not another page's (L-134).
        title={
          state ? (state.dayName ?? t('untitled')) : state === null ? t('title') : NO_BREAK_SPACE
        }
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
      {state && <PastWorkout state={state} />}
      {state === null && <p className="text-body text-ink-2">{tSummary('missing')}</p>}
    </main>
  )
}
