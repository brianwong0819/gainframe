'use client'

import type { Workout } from '@gainframe/shared'
import { useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

import { planStore, repositories, workoutSession } from '@/db/client'
import { Pressable } from '@/ui/pressable'

import { markJustFinished } from './just-finished'
import { sendRestAlarm } from './use-rest-alarm'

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
  const router = useRouter()
  const [discarding, setDiscarding] = useState(false)
  // Finishing opens the workout's summary; discarding returns to the tab.
  const leave = (write: Promise<unknown>, to: string) => {
    onDone()
    // The rest ends with the workout; this screen closes before it sees it.
    void sendRestAlarm({ endsAt: null })
    if (to !== '/workout') markJustFinished(workout.id)
    void write.then(() => {
      router.replace(to)
    })
  }
  const summary = `/workout/summary#${workout.id}`
  return (
    <div className="flex flex-col gap-20">
      <p className="text-body text-ink-2">
        {done === 0 ? t('finishEmptyBody') : t('finishBody', { done })}
      </p>
      <Pressable
        onClick={() => {
          if (done === 0) leave(repositories.workouts.remove(workout.id), '/workout')
          else leave(workoutSession.finish(workout.id), summary)
        }}
        className="rounded-ctl bg-ink py-12 text-body font-semibold text-bg"
      >
        {t('finishConfirm')}
      </Pressable>
      {workout.planDayId === null && done > 0 && (
        <Pressable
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
          className="rounded-ctl bg-sunk py-12 text-body font-semibold text-ink"
        >
          {t('finishAndSave')}
        </Pressable>
      )}
      {done > 0 && (
        <Pressable
          onClick={() => {
            if (discarding) leave(repositories.workouts.remove(workout.id), '/workout')
            else setDiscarding(true)
          }}
          className="self-start rounded-full bg-sunk px-16 py-12 text-label font-semibold text-ink-2"
        >
          {discarding ? t('discardConfirm', { done }) : t('discard')}
        </Pressable>
      )}
    </div>
  )
}
