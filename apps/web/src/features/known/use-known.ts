'use client'

import { dailyWeights, knownFacts, type LocalDate } from '@gainframe/shared'
import { useCallback } from 'react'

import { db } from '@/db/client'
import { completedSets, liveRows } from '@/db/live-rows'
import { currentProfile } from '@/db/profile'
import { useLiveQuery } from '@/db/use-live-query'
import { deviceTimeZone } from '@/i18n/time-zone'

async function readKnown(today: LocalDate) {
  const [
    workouts,
    slots,
    sets,
    custom,
    plans,
    planItems,
    metrics,
    measurements,
    meals,
    items,
    profile,
    corrections,
  ] = await Promise.all([
    liveRows(db.workouts),
    liveRows(db.workoutExercises),
    completedSets(db),
    db.exercises.toArray(),
    liveRows(db.plans),
    liveRows(db.planItems),
    liveRows(db.bodyMetrics),
    db.bodyMeasurements.toArray(),
    liveRows(db.meals),
    liveRows(db.mealItems),
    currentProfile(db),
    db.factCorrections.toArray(),
  ])
  const facts = knownFacts({
    today,
    timeZone: profile?.timeZone ?? deviceTimeZone(),
    workouts,
    slots,
    sets,
    custom,
    plans,
    planItems,
    weights: dailyWeights(metrics),
    measurements,
    meals,
    items,
    corrections,
  })
  // The custom exercises, deleted ones included, to name the lifts.
  return { ...facts, custom }
}

export type KnownView = Awaited<ReturnType<typeof readKnown>>

/** "What it knows about you" for `today`, kept current; undefined while loading. */
export function useKnown(today: LocalDate): KnownView | undefined {
  const read = useCallback(() => readKnown(today), [today])
  return useLiveQuery(read)
}
