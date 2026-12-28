'use client'

import {
  currentLighterWeek,
  doneOn,
  type Exercise,
  inLighterWeek,
  lastOfPlanDay,
  type LighterWeek,
  type LocalDate,
} from '@gainframe/shared'
import { useTranslations } from 'next-intl'
import { useState } from 'react'

import { db, workoutSession } from '@/db/client'
import type { UpNext } from '@/db/plans'
import { useLiveQuery } from '@/db/use-live-query'
import { loadWorkoutHistory } from '@/db/workout-history'
import type { WorkoutSummaryState } from '@/db/workout-summary'
import type { ActiveWorkoutState } from '@/db/workout-session-active'
import { deviceTimeZone } from '@/i18n/time-zone'
import { useToday } from '@/i18n/use-today'
import { Button } from '@/ui/button'
import { useOpenPage } from '@/ui/use-open-page'

import { UpNextCard, useUpNext } from '../plans/up-next-card'
import { useActiveWorkout } from './active-workout'
import { ContinueCard } from './continue-card'

const loadHistory = () => loadWorkoutHistory(db)
const allCustomExercises = (): Promise<Exercise[]> => db.exercises.toArray()
const loadLighterWeeks = () => db.lighterWeeks.toArray()
const noExercises: Exercise[] = []

export interface WorkoutOverview {
  active: ActiveWorkoutState | null
  upNext: UpNext | null
  // Finished workouts, newest first.
  history: WorkoutSummaryState[]
  // Today's latest workout, unless it was cut short; null while today's is still to do.
  doneToday: WorkoutSummaryState | null
  custom: Exercise[]
  today: LocalDate
  // The lighter week in progress or about to start (M9-10).
  lighterWeek: LighterWeek | null
  // Whether a workout started today is a lighter one.
  lighter: boolean
  // Stores a new workout with `write` and opens it.
  start: (write: () => Promise<unknown>) => void
}

// What the Today and Workout tabs lead with: the workout in progress, the
// plan's next day and the finished workouts. Undefined until all of it has
// loaded, so a card that appears late cannot push another under a finger
// mid-tap. After `start` it stays as it was until the workout page has opened,
// or "continue" would take the start card's place for a moment (L-134).
export function useWorkoutOverview(): WorkoutOverview | undefined {
  const openPage = useOpenPage()
  const [held, setHeld] = useState<WorkoutOverview | null>(null)
  const active = useActiveWorkout()
  const upNext = useUpNext()
  const history = useLiveQuery(loadHistory)
  const lighterWeeks = useLiveQuery(loadLighterWeeks)
  const custom = useLiveQuery(allCustomExercises) ?? noExercises
  const today = useToday()
  if (active === undefined || upNext === undefined) return undefined
  if (history === undefined || lighterWeeks === undefined) return undefined
  if (held !== null) return held
  const overview: WorkoutOverview = {
    active,
    upNext,
    history,
    doneToday: doneOn(history, today),
    custom,
    today,
    lighterWeek: currentLighterWeek(lighterWeeks, today),
    lighter: inLighterWeek(lighterWeeks, today),
    start: (write) => {
      setHeld(overview)
      void write().then(
        () => {
          openPage('/workout/session')
        },
        (reason: unknown) => {
          // Nothing opens: follow the database again. Diagnostics records it.
          setHeld(null)
          throw reason
        },
      )
    },
  }
  return overview
}

// The one workout action of the moment: continue the workout in progress,
// start the plan's next day, or start an empty workout when there is no plan.
// Once today's workout is done, a further one is offered with a quiet button, and
// so is an empty workout under the plans on a first day (M7-95).
export function NextWorkout({ overview }: { overview: WorkoutOverview }) {
  const t = useTranslations('workout')
  const { active, upNext, history, doneToday, custom, lighter, start } = overview
  if (active) return <ContinueCard state={active} custom={custom} />
  const quiet = doneToday !== null || (upNext === null && history.length === 0)
  if (upNext) {
    const last = lastOfPlanDay(history, upNext.day.id)
    return (
      <UpNextCard upNext={upNext} last={last} lighter={lighter} quiet={quiet} onStart={start} />
    )
  }
  return (
    <Button
      kind={quiet ? 'quiet' : 'main'}
      opensPage
      onClick={() => {
        start(() => workoutSession.start(deviceTimeZone()))
      }}
    >
      {t('start')}
    </Button>
  )
}
