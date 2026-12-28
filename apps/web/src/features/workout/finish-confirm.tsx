'use client'

import type { Workout } from '@gainframe/shared'
import { useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

import { planStore, repositories, workoutSession } from '@/db/client'
import { Button } from '@/ui/button'

import { markJustFinished } from './just-finished'
import { sendRestAlarm } from './use-rest-alarm'

// Leaves the workout after `write`: finishing opens its summary; discarding
// returns to the tab.
export function useLeaveWorkout(workout: Workout) {
  const router = useRouter()
  return (write: Promise<unknown>, to: string) => {
    // The rest ends with the workout; this screen closes before it sees it.
    void sendRestAlarm({ endsAt: null })
    if (to !== '/workout') markJustFinished(workout.id)
    void write.then(() => {
      router.replace(to)
    })
  }
}

export const summaryPath = (workout: Workout) => `/workout/summary#${workout.id}`

// Finishing keeps the workout; discarding deletes it with its sets, so it asks
// twice. A workout with no completed set is not kept: finishing it deletes it,
// so history never lists an empty workout.
export function FinishConfirm({
  workout,
  done,
  onDone,
}: {
  workout: Workout
  done: number
  onDone: () => void
}) {
  const t = useTranslations('workout')
  const tPlans = useTranslations('plans')
  const [discarding, setDiscarding] = useState(false)
  const leaveWorkout = useLeaveWorkout(workout)
  const leave = (write: Promise<unknown>, to: string) => {
    onDone()
    leaveWorkout(write, to)
  }
  const summary = summaryPath(workout)
  return (
    <div className="flex flex-col gap-20">
      <p className="text-body text-ink-2">
        {done === 0 ? t('finishEmptyBody') : t('finishBody', { done })}
      </p>
      <div className="flex flex-col gap-8">
        <Button
          kind="main"
          onClick={() => {
            if (done === 0) leave(repositories.workouts.remove(workout.id), '/workout')
            else leave(workoutSession.finish(workout.id), summary)
          }}
        >
          {t('finishConfirm')}
        </Button>
        {workout.planDayId === null && done > 0 && (
          <Button
            kind="second"
            onClick={() => {
              leave(
                workoutSession.finish(workout.id).then(() =>
                  planStore.saveWorkoutAsDay(workout.id, {
                    plan: tPlans('newName'),
                    day: (n) => tPlans('dayName', { n }),
                  }),
                ),
                summary,
              )
            }}
          >
            {t('finishAndSave')}
          </Button>
        )}
      </div>
      {done > 0 && (
        <Button
          kind="delete"
          size="small"
          onClick={() => {
            if (discarding) leave(repositories.workouts.remove(workout.id), '/workout')
            else setDiscarding(true)
          }}
          className="self-start"
        >
          {discarding ? t('discardConfirm', { done }) : t('discard')}
        </Button>
      )}
    </div>
  )
}
