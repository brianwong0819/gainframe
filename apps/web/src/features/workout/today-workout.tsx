'use client'

import { formatClock, type Exercise } from '@gainframe/shared'
import { useTranslations } from 'next-intl'

import { db, workoutSession } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'
import type { WorkoutSummaryState } from '@/db/workout-summary'
import { deviceTimeZone } from '@/i18n/time-zone'
import { Chevron } from '@/ui/chevron'
import { Button, buttonClass } from '@/ui/button'
import { Pressable, PressableLink } from '@/ui/pressable'

import { estimateDayS } from '../plans/estimate'
import { useDurationText } from './duration'
import type { WorkoutOverview } from './next-workout'
import { useElapsedS, useWorkoutDay } from './session-header'

const allCustomExercises = (): Promise<Exercise[]> => db.exercises.toArray()

const rowClass = 'flex items-center justify-between gap-12 rounded-group bg-surface p-16'

// The Today tab's workout row: the day to do (or the one in progress) with its
// length and one button, or, once today's workout is done, that workout. The
// exercise list, the other days and the empty workout stay on the Workout tab,
// which leads with the full card. Someone who has never trained here and has no
// plan is offered the ready-made plans first (M7-42).
export function TodayWorkout({ overview }: { overview: WorkoutOverview }) {
  const { active, upNext, doneToday, history, lighter, start } = overview
  if (active)
    return <ActiveRow startedAt={active.workout.startedAt} dayId={active.workout.planDayId} />
  if (doneToday) return <DoneRow done={doneToday} nextDay={upNext?.day.name ?? null} />
  if (upNext) return <UpNextRow upNext={upNext} lighter={lighter} onStart={start} />
  if (history.length === 0) return <FirstWorkoutRows onStart={start} />
  return <EmptyRow onStart={start} />
}

function ActiveRow({ startedAt, dayId }: { startedAt: string; dayId: string | null }) {
  const t = useTranslations('workout')
  const elapsedS = useElapsedS(startedAt)
  const day = useWorkoutDay(dayId)
  return (
    <PressableLink href="/workout/session" className={rowClass}>
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-body font-semibold text-ink">
          {day?.dayName ?? t('active')}
        </span>
        <span className="num text-label text-ink-3" role="timer">
          {formatClock(elapsedS)}
        </span>
      </span>
      <span className={buttonClass({ kind: 'main', size: 'small', className: 'shrink-0' })}>
        {t('continue')}
      </span>
    </PressableLink>
  )
}

// Today's workout is done: what it was, opening it, and the plan's next day. A
// further workout starts from the Workout tab.
function DoneRow({ done, nextDay }: { done: WorkoutSummaryState; nextDay: string | null }) {
  const t = useTranslations('workout')
  const sets = done.summary.setsDone
  return (
    <PressableLink href={`/workout/past#${done.workout.id}`} className={rowClass}>
      <span className="flex min-w-0 flex-col">
        <span className="text-body font-semibold text-ink">
          {done.dayName === null
            ? t('doneToday', { sets })
            : t('doneDay', { day: done.dayName, sets })}
        </span>
        {nextDay !== null && (
          <span className="truncate text-label text-ink-3">{t('nextDay', { day: nextDay })}</span>
        )}
      </span>
      <span className="text-ink-3">
        <Chevron direction="right" />
      </span>
    </PressableLink>
  )
}

function UpNextRow({
  upNext,
  lighter,
  onStart,
}: {
  upNext: NonNullable<WorkoutOverview['upNext']>
  lighter: boolean
  onStart: WorkoutOverview['start']
}) {
  const t = useTranslations('plans')
  const duration = useDurationText()
  const custom = useLiveQuery(allCustomExercises) ?? []
  const { day, days, items, again } = upNext
  const estimateS = estimateDayS(items, custom, lighter)
  return (
    <section className={rowClass}>
      <div className="flex min-w-0 flex-col">
        <h2 className="truncate text-body font-semibold text-ink">{day.name}</h2>
        {estimateS > 0 && (
          <p className="text-label text-ink-3">
            {t(lighter ? 'estimateLighter' : 'estimate', { duration: duration(estimateS) })}
          </p>
        )}
        {again && days.length > 1 && (
          <p className="text-label text-ink-2">{t('again', { ...again })}</p>
        )}
      </div>
      <Button
        kind="main"
        size="small"
        className="shrink-0"
        opensPage
        aria-label={t('startDay', { day: day.name })}
        onClick={() => {
          onStart(() => workoutSession.startFromPlanDay(day.id, deviceTimeZone()))
        }}
      >
        {t('startShort')}
      </Button>
    </section>
  )
}

// The ready-made plans, for someone who has never trained here and has no plan.
export function FirstPlanLink() {
  const t = useTranslations('workout')
  return (
    <PressableLink
      href="/workout/templates"
      className="flex items-center justify-between gap-12 py-16"
    >
      <span className="flex min-w-0 flex-col">
        <span className="text-body font-semibold text-ink">{t('firstPlan')}</span>
        <span className="text-label text-ink-3">{t('firstPlanHint')}</span>
      </span>
      <span className={buttonClass({ kind: 'main', size: 'small', className: 'shrink-0' })}>
        {t('firstPlanOpen')}
      </span>
    </PressableLink>
  )
}

function FirstWorkoutRows({ onStart }: { onStart: WorkoutOverview['start'] }) {
  const tPlans = useTranslations('plans')
  return (
    <section className="flex flex-col rounded-group bg-surface px-16">
      <FirstPlanLink />
      <Pressable
        opensPage
        onClick={() => {
          onStart(() => workoutSession.start(deviceTimeZone()))
        }}
        className="flex min-h-tap items-center justify-between gap-12 border-t border-line py-12 text-left"
      >
        <span className="text-body text-ink">{tPlans('emptyWorkout')}</span>
        <span className="text-ink-3">
          <Chevron direction="right" />
        </span>
      </Pressable>
    </section>
  )
}

function EmptyRow({ onStart }: { onStart: WorkoutOverview['start'] }) {
  const t = useTranslations('workout')
  const tPlans = useTranslations('plans')
  return (
    <section className={rowClass}>
      <p className="min-w-0 text-body font-semibold text-ink">{tPlans('emptyWorkout')}</p>
      <Button
        kind="main"
        size="small"
        className="shrink-0"
        opensPage
        onClick={() => {
          onStart(() => workoutSession.start(deviceTimeZone()))
        }}
      >
        {t('start')}
      </Button>
    </section>
  )
}
