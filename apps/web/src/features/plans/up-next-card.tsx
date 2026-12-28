'use client'

import type { Exercise, WorkoutSummaryEntry } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'

import { SEPARATOR } from '@/i18n/keep-together'
import { db, planStore, workoutSession } from '@/db/client'
import { deviceTimeZone } from '@/i18n/time-zone'
import type { UpNext } from '@/db/plans'
import { useLiveQuery } from '@/db/use-live-query'
import { Button } from '@/ui/button'
import { Pressable } from '@/ui/pressable'
import { Sheet } from '@/ui/sheet'

import { exerciseName } from '../exercises/library'
import { formatDay } from '../history/dates'
import { useDurationText } from '../workout/duration'
import { findExercise } from '../workout/exercise-info'
import { estimateDayS } from './estimate'

const loadUpNext = () => planStore.upNext()
const allCustomExercises = (): Promise<Exercise[]> => db.exercises.toArray()

// The active plan's next day; null without one, undefined while loading.
export function useUpNext(): UpNext | null | undefined {
  return useLiveQuery(loadUpNext)
}

// Today's day of the active plan with its exercises, a rough length, why it is
// offered again after a workout cut short, what the day came to the last time
// it was done in full (`last`, null if never) and the button to start it. The
// user can pick another day of the plan instead, or start an empty workout.
export function UpNextCard({
  upNext,
  last,
  lighter,
  quiet,
  onStart,
}: {
  upNext: UpNext
  last: WorkoutSummaryEntry | null
  // In a lighter week (M9-10): half the sets, so a shorter day.
  lighter: boolean
  // Today's workout is done, so this day is for next time.
  quiet: boolean
  // Stores a new workout with `write` and opens it.
  onStart: (write: () => Promise<unknown>) => void
}) {
  const t = useTranslations('plans')
  const tWorkout = useTranslations('workout')
  const duration = useDurationText()
  const locale = useLocale()
  const custom = useLiveQuery(allCustomExercises) ?? []
  const [picking, setPicking] = useState(false)
  const { plan, day, n, days, items, again } = upNext
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 })
  const estimateS = estimateDayS(items, custom, lighter)

  const startDay = (dayId: string) => {
    onStart(() => workoutSession.startFromPlanDay(dayId, deviceTimeZone()))
  }

  return (
    <section className="flex flex-col gap-12 rounded-group bg-surface p-16">
      <div className="flex items-baseline justify-between gap-12 text-label text-ink-3">
        <p className="min-w-0 truncate">
          {t('upNext', { n, count: days.length, plan: plan.name })}
        </p>
        {estimateS > 0 && (
          <p className="shrink-0">
            {t(lighter ? 'estimateLighter' : 'estimate', { duration: duration(estimateS) })}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-4">
        <h2 className="text-section">{day.name}</h2>
        {again && days.length > 1 && (
          <p className="text-label text-ink-2">{t('again', { ...again })}</p>
        )}
      </div>
      {/* Lines break between the exercises, not inside a Chinese name. */}
      <p className="text-label break-keep text-ink-2">
        {items.length === 0
          ? t('noItems')
          : items
              .map((item) => exerciseName(findExercise(item.exerciseId, custom), locale))
              .join(SEPARATOR)}
      </p>
      {last && (
        <p className="flex items-baseline justify-between gap-12 rounded-ctl bg-bg px-12 py-8 text-label text-ink-3">
          <span className="min-w-0 truncate">
            {t(again ? 'lastFull' : 'lastTime', {
              date: formatDay(last.workout.localDate, locale),
            })}
          </span>
          <span className="shrink-0 text-ink-2">
            {last.summary.durationS !== null && `${duration(last.summary.durationS)} · `}
            <span className="num">{number.format(last.summary.volumeKg)}</span>{' '}
            {tWorkout('unit.kg')}
          </span>
        </p>
      )}
      <Button
        kind={quiet ? 'second' : 'main'}
        opensPage
        onClick={() => {
          startDay(day.id)
        }}
      >
        {/* A long day name wraps: the inset keeps it off the pill's round ends. */}
        <span className="block px-8 text-balance">{t('startDay', { day: day.name })}</span>
      </Button>
      <div className="flex flex-wrap gap-8">
        {days.length > 1 && (
          <Button
            kind="second"
            size="small"
            onClick={() => {
              setPicking(true)
            }}
          >
            {t('otherDay')}
          </Button>
        )}
        <Button
          kind="second"
          size="small"
          opensPage
          onClick={() => {
            onStart(() => workoutSession.start(deviceTimeZone()))
          }}
        >
          {t('emptyWorkout')}
        </Button>
      </div>
      <Sheet
        open={picking}
        onClose={() => {
          setPicking(false)
        }}
        closeLabel={t('close')}
        title={t('pickDay')}
      >
        <ul>
          {days.map((other, index) => (
            <li key={other.id} className="border-t border-line first:border-t-0">
              <Pressable
                opensPage
                onClick={() => {
                  setPicking(false)
                  startDay(other.id)
                }}
                className="flex w-full flex-col py-12 text-left"
              >
                <span className="text-body text-ink">{other.name}</span>
                <span className="text-label text-ink-3">
                  {t('dayOf', { n: index + 1, count: days.length })}
                  {other.id === day.id && ` · ${t('nextUp')}`}
                </span>
              </Pressable>
            </li>
          ))}
        </ul>
      </Sheet>
    </section>
  )
}
