'use client'

import type { Exercise, RecentRecord } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'

import { weightUnits } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'

import { exerciseName } from '../exercises/library'
import { formatDay } from '../history/dates'
import { findExercise } from './exercise-info'
import { setTextFor } from './set-text'

const loadWeightUnits = () => weightUnits.all()

// The latest record of each exercise: its name and day, and the set in the
// number face as the workout reads it ("80 kg × 5", "+10 kg × 1:00").
export function RecentRecords({
  records,
  custom,
}: {
  records: readonly RecentRecord[]
  custom: readonly Exercise[]
}) {
  const t = useTranslations('today')
  const tWorkout = useTranslations('workout')
  const locale = useLocale()
  const units = useLiveQuery(loadWeightUnits)
  if (records.length === 0) return null
  return (
    <section className="flex flex-col rounded-group bg-surface px-16 pt-16">
      <h2 className="text-label text-ink-3">{t('records')}</h2>
      <ul>
        {records.map(({ set, workout }) => {
          const exercise = findExercise(set.exerciseId, custom)
          const unit = units?.get(set.exerciseId) ?? 'kg'
          return (
            <li
              key={set.id}
              className="flex items-center justify-between gap-12 border-t border-line py-12 first:border-t-0"
            >
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-body text-ink">
                  {exerciseName(exercise, locale)}
                </span>
                <span className="text-label text-ink-3">
                  {formatDay(workout.localDate, locale)}
                </span>
              </span>
              <span className="num shrink-0 text-body font-semibold text-ink">
                {setTextFor(exercise, unit, tWorkout).full(set)}
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
