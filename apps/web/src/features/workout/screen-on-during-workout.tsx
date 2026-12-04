'use client'

import { useEffect } from 'react'

import { workoutSession } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'

import { watchScreenOn } from './screen-on'

const findActive = () => workoutSession.findActive()

// Keeps the screen on from the start of a workout to its end, on every tab.
export function ScreenOnDuringWorkout() {
  const inProgress = useLiveQuery(findActive) !== undefined
  useEffect(() => (inProgress ? watchScreenOn() : undefined), [inProgress])
  return null
}
