'use client'

import { formatClock, type Exercise } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'

import type { ActiveWorkoutState } from '@/db/workout-session-active'
import { buttonClass } from '@/ui/button'
import { NO_BREAK_SPACE } from '@/ui/no-break-space'
import { PressableLink } from '@/ui/pressable'

import { exerciseName } from '../exercises/library'
import { selectedSet } from './set-selection'
import { findExercise } from './exercise-info'
import { setName } from './set-text'
import { SetProgress, useElapsedS, useWorkoutDay } from './session-header'

// The workout in progress on the Workout tab: what is being done, for how
// long, how far along it is and the set that comes next. The whole card leads
// back to it.
export function ContinueCard({
  state,
  custom,
}: {
  state: ActiveWorkoutState
  custom: readonly Exercise[]
}) {
  const t = useTranslations('workout')
  const locale = useLocale()
  const elapsedS = useElapsedS(state.workout.startedAt)
  const day = useWorkoutDay(state.workout.planDayId)
  // The name is read last; a blank line holds its place, or it pushes the button
  // and the cards below down (L-134).
  const loading = state.workout.planDayId !== null && day === undefined
  const dayName = loading ? NO_BREAK_SPACE : day?.dayName
  const sets = state.slots.flatMap((slot) => slot.sets)
  const done = sets.filter((set) => set.completedAt !== null).length
  const next = selectedSet(state, null)
  return (
    <PressableLink
      href="/workout/session"
      className="flex flex-col gap-12 rounded-group border-2 border-accent-soft bg-surface p-16"
    >
      <span className="flex items-center justify-between gap-12">
        <span className="text-label font-semibold text-accent">{t('active')}</span>
        <span className="num text-body font-semibold text-ink" role="timer">
          {formatClock(elapsedS)}
        </span>
      </span>
      <span className="flex flex-col gap-4">
        {dayName != null && <span className="truncate text-section">{dayName}</span>}
        <span className="truncate text-label text-ink-2">
          {next
            ? t('nextSet', {
                name: exerciseName(findExercise(next.exerciseId, custom), locale),
                set: setName(next, t),
              })
            : t('progress', { exercises: state.slots.length, done })}
        </span>
      </span>
      <SetProgress done={done} total={sets.length} />
      <span className={buttonClass({ kind: 'main' })}>{t('continue')}</span>
    </PressableLink>
  )
}
