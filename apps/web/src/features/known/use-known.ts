'use client'

import { dailyWeights, knownFacts, type LocalDate } from '@gainframe/shared'
import { useCallback } from 'react'

import { db } from '@/db/client'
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
    db.workouts.filter((workout) => workout.deletedAt === null).toArray(),
    db.workoutExercises.filter((slot) => slot.deletedAt === null).toArray(),
    db.workoutSets.filter((set) => set.deletedAt === null && set.completedAt !== null).toArray(),
    db.exercises.toArray(),
    db.plans.filter((plan) => plan.deletedAt === null).toArray(),
    db.planItems.filter((item) => item.deletedAt === null).toArray(),
    db.bodyMetrics.filter((metric) => metric.deletedAt === null).toArray(),
    db.bodyMeasurements.toArray(),
    db.meals.filter((meal) => meal.deletedAt === null).toArray(),
    db.mealItems.filter((item) => item.deletedAt === null).toArray(),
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
