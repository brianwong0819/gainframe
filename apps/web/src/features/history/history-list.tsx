'use client'

import { type Exercise, totalWorkouts } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useCallback, useDeferredValue, useState } from 'react'

import { db } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'
import { loadWorkoutHistory } from '@/db/workout-history'
import type { WorkoutSummaryState } from '@/db/workout-summary'
import { Chevron } from '@/ui/chevron'
import { PressableLink } from '@/ui/pressable'
import { RecordTag } from '@/ui/record-tag'

import { exerciseName } from '../exercises/library'
import { useDurationText } from '../workout/duration'
import { findExercise } from '../workout/exercise-info'
import { exerciseLines, mainMuscles } from './card-lines'
import { formatDay, formatMonth, formatTime } from './dates'
import { keepPlace, keptPlace } from './place'

const loadHistory = () => loadWorkoutHistory(db)
// Custom exercises including deleted ones, so names never go missing.
const allCustomExercises = (): Promise<Exercise[]> => db.exercises.toArray()

// How many workouts are drawn at once; more than fill the tallest screen.
const firstDrawn = 20

// How many of its main muscle groups a card tags.
const shownMuscles = 3

// Finished workouts, newest first, under a heading per month with what the
// month added up to. Each card shows the plan day (or "Free workout") with its
// plan and time, the muscle groups trained most, the exercises on one line,
// and the time, sets, volume and records; a tap opens its detail.
export function HistoryList() {
  const t = useTranslations('history')
  const entries = useLiveQuery(loadHistory)
  const custom = useLiveQuery(allCustomExercises)
  if (entries === undefined || custom === undefined) return null
  if (entries.length === 0) return <p className="text-body text-ink-2">{t('none')}</p>
  return <Months entries={entries} custom={custom} />
}

// The newest workouts are drawn first and the rest right after, in a render
// that gives way to taps and scrolling: two years are over 300 cards (L-092).
// On the way back from a workout, its card returns to where it was tapped
// before anything is painted. A card beyond the first part needs every card
// above it, so nothing is drawn until they all are, rather than the top of the
// list followed by a jump.
function Months({
  entries,
  custom,
}: {
  entries: readonly WorkoutSummaryState[]
  custom: readonly Exercise[]
}) {
  const t = useTranslations('history')
  const locale = useLocale()
  const [place] = useState(keptPlace)
  const placeIndex = entries.findIndex(({ workout }) => workout.id === place?.workoutId)
  // A card in the first part also gets a screen of cards below it, or the page
  // would be too short to scroll to it; without a place the index is -1.
  const drawnFirst = placeIndex < firstDrawn ? firstDrawn + placeIndex + 1 : 0
  const drawn = useDeferredValue(entries.length, drawnFirst)
  const returnToPlace = useCallback(
    (card: HTMLLIElement | null) => {
      if (card === null || place === null) return
      window.scrollBy(0, card.getBoundingClientRect().top - place.top)
    },
    [place],
  )
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 })
  const shown = new Set(entries.slice(0, drawn))
  // Whole months, so a month's totals never count only the part drawn.
  const months = Map.groupBy(entries, ({ workout }) => workout.localDate.slice(0, 7))
  return (
    <>
      {[...months.values()].map((month) => {
        const first = month[0]
        if (first === undefined || !shown.has(first)) return null
        const heading = formatMonth(first.workout.localDate, locale)
        const totals = totalWorkouts(month)
        return (
          <section key={heading} aria-label={heading} className="flex flex-col gap-8">
            <div className="flex items-baseline justify-between gap-8">
              <h2 className="text-label font-semibold text-ink-3">{heading}</h2>
              <p className="text-label text-ink-3">
                {totals.volumeKg > 0
                  ? t('monthTotals', {
                      workouts: totals.workouts,
                      sets: totals.setsDone,
                      volume: number.format(totals.volumeKg),
                    })
                  : t('monthTotalsNoVolume', { workouts: totals.workouts, sets: totals.setsDone })}
              </p>
            </div>
            <ul className="flex flex-col gap-8">
              {month
                .filter((entry) => shown.has(entry))
                .map((entry) => (
                  <li
                    key={entry.workout.id}
                    ref={entry.workout.id === place?.workoutId ? returnToPlace : undefined}
                  >
                    <HistoryCard entry={entry} custom={custom} />
                  </li>
                ))}
            </ul>
          </section>
        )
      })}
    </>
  )
}

function HistoryCard({
  entry: { workout, summary, planName, dayName },
  custom,
}: {
  entry: WorkoutSummaryState
  custom: readonly Exercise[]
}) {
  const t = useTranslations('history')
  const tMuscle = useTranslations('muscle')
  const locale = useLocale()
  const duration = useDurationText()
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 })
  const lines = exerciseLines(summary.exercises)
  const muscles = mainMuscles(lines, (id) => findExercise(id, custom).muscle, shownMuscles)
  const names = new Intl.ListFormat(locale, { type: 'conjunction', style: 'narrow' }).format(
    lines.map(({ exerciseId }) => exerciseName(findExercise(exerciseId, custom), locale)),
  )
  const when = t('when', {
    date: formatDay(workout.localDate, locale),
    time: formatTime(workout.startedAt, locale),
  })

  return (
    <PressableLink
      href={`/workout/past#${workout.id}`}
      onClick={({ currentTarget }) => {
        // The list item, since the link itself shrinks under the finger.
        const card = currentTarget.closest('li')
        if (card === null) return
        keepPlace({ workoutId: workout.id, top: card.getBoundingClientRect().top })
      }}
      className="flex items-center justify-between gap-12 rounded-group bg-surface p-16"
    >
      <span className="flex min-w-0 flex-1 flex-col gap-8">
        <span className="flex flex-col gap-4">
          <span className="flex items-center gap-8">
            <span className="truncate text-body font-semibold text-ink">
              {dayName ?? t('untitled')}
            </span>
            {summary.recordCount > 0 && (
              <RecordTag>{t('records', { count: summary.recordCount })}</RecordTag>
            )}
          </span>
          <span className="flex text-label text-ink-3">
            {planName !== null && (
              <>
                <span className="truncate">{planName}</span>
                <span className="shrink-0 whitespace-pre"> · </span>
              </>
            )}
            <span className="shrink-0">{when}</span>
          </span>
        </span>
        <span className="flex flex-col gap-4">
          <span className="flex items-center gap-8">
            {muscles.map((muscle) => (
              <span
                key={muscle}
                className="shrink-0 rounded-full bg-sunk px-8 text-label text-ink-2"
              >
                {tMuscle(muscle)}
              </span>
            ))}
            <span className="truncate text-label text-ink-2">{names}</span>
          </span>
          <span className="truncate text-label text-ink">
            {summary.volumeKg > 0
              ? t('stats', {
                  duration: duration(summary.durationS ?? 0),
                  sets: summary.setsDone,
                  volume: number.format(summary.volumeKg),
                })
              : t('statsNoVolume', {
                  duration: duration(summary.durationS ?? 0),
                  sets: summary.setsDone,
                })}
          </span>
        </span>
      </span>
      <span className="text-ink-3">
        <Chevron direction="right" />
      </span>
    </PressableLink>
  )
}
