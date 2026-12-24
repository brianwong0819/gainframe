'use client'

import {
  currentLighterWeek,
  type Exercise,
  inLighterWeek,
  lastOfPlanDay,
  type LighterWeek,
  type LocalDate,
  toLocalDate,
} from '@gainframe/shared'
import { useTranslations } from 'next-intl'
import { useState } from 'react'

import { db, workoutSession } from '@/db/client'
import type { UpNext } from '@/db/plans'
import { useLiveQuery } from '@/db/use-live-query'
import { loadWorkoutHistory } from '@/db/workout-history'
import type { WorkoutSummaryState } from '@/db/workout-summary'
import type { ActiveWorkoutState } from '@/db/workout-session'
import { deviceTimeZone } from '@/i18n/time-zone'
import { Pressable } from '@/ui/pressable'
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
  custom: Exercise[]
  today: LocalDate
  // The lighter week in progress or about to start (M9-10).
  lighterWeek: LighterWeek | null
  // Whether a workout started today is a lighter one.
  lighter: boolean
}

// What the Today and Workout tabs lead with: the workout in progress, the
// plan's next day and the finished workouts. Undefined until all of it has
// loaded, so a card that appears late cannot push another under a finger
// mid-tap.
export function useWorkoutOverview(): WorkoutOverview | undefined {
  const active = useActiveWorkout()
  const upNext = useUpNext()
  const history = useLiveQuery(loadHistory)
  const lighterWeeks = useLiveQuery(loadLighterWeeks)
  const custom = useLiveQuery(allCustomExercises) ?? noExercises
  const [today] = useState(() => toLocalDate(new Date().toISOString(), deviceTimeZone()))
  if (active === undefined || upNext === undefined) return undefined
  if (history === undefined || lighterWeeks === undefined) return undefined
  return {
    active,
    upNext,
    history,
    custom,
    today,
    lighterWeek: currentLighterWeek(lighterWeeks, today),
    lighter: inLighterWeek(lighterWeeks, today),
  }
}

// The one workout action of the moment: continue the workout in progress,
// start the plan's next day, or start an empty workout when there is no plan.
export function NextWorkout({ overview }: { overview: WorkoutOverview }) {
  const t = useTranslations('workout')
  const openPage = useOpenPage()
  const { active, upNext, history, custom, lighter } = overview
  if (active) return <ContinueCard state={active} custom={custom} />
  if (upNext) {
    const last = lastOfPlanDay(history, upNext.day.id)
    return <UpNextCard upNext={upNext} last={last} lighter={lighter} />
  }
  return (
    <Pressable
      opensPage
      onClick={() => {
        void workoutSession.start(deviceTimeZone()).then(() => {
          openPage('/workout/session')
        })
      }}
      className="rounded-ctl bg-accent py-12 text-body font-semibold text-accent-ink"
    >
      {t('start')}
    </Pressable>
  )
}
