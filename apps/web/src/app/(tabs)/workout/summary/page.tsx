'use client'

import { useTranslations } from 'next-intl'
import { useMemo } from 'react'

import { db } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'
import { loadWorkoutSummary } from '@/db/workout-summary'
import { WorkoutSummaryView } from '@/features/workout/workout-summary'
import { PageHeader } from '@/ui/page-header'
import { ButtonLink } from '@/ui/button'
import { useIdFromHash } from '@/ui/use-id-from-hash'

// A finished workout's summary, at /workout/summary#<id>; finishing a workout
// opens it.
export default function WorkoutSummaryPage() {
  const t = useTranslations('summary')
  const tWorkout = useTranslations('workout')
  const workoutId = useIdFromHash()
  const query = useMemo(
    () => () =>
      workoutId === null || workoutId === undefined
        ? Promise.resolve(null)
        : loadWorkoutSummary(db, workoutId),
    [workoutId],
  )
  const state = useLiveQuery(query)
  const done = (
    <ButtonLink kind="main" href="/workout">
      {t('done')}
    </ButtonLink>
  )
  return (
    <main className="flex flex-col gap-20">
      <PageHeader back={{ href: '/workout', label: tWorkout('title') }} title={t('title')} />
      {workoutId !== undefined && state && (
        <WorkoutSummaryView state={state}>{done}</WorkoutSummaryView>
      )}
      {workoutId !== undefined && state === null && (
        <>
          <p className="text-body text-ink-2">{t('missing')}</p>
          {done}
        </>
      )}
    </main>
  )
}
