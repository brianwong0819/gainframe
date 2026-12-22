'use client'

import {
  type LocalDate,
  type StrengthStanding,
  strengthStanding,
  toLocalDate,
  type WeightUnit,
} from '@gainframe/shared'
import { useCallback, useState } from 'react'

import { liveBodyMetrics } from '@/db/body-metrics'
import { db, weightUnits } from '@/db/client'
import { currentProfile } from '@/db/profile'
import { useLiveQuery } from '@/db/use-live-query'
import { deviceTimeZone } from '@/i18n/time-zone'

export interface StandingState {
  // Null when there is nothing to compare (`strengthStanding`).
  standing: StrengthStanding | null
  unit: WeightUnit
}

/**
 * Where the user's best lately in an exercise sits among powerlifters, as of
 * `date` (today when left out), kept current; undefined while loading.
 */
export function useStanding(exerciseId: string, date?: LocalDate): StandingState | undefined {
  const [today] = useState(() => toLocalDate(new Date().toISOString(), deviceTimeZone()))
  const day = date ?? today
  const read = useCallback(async (): Promise<StandingState> => {
    const [workouts, sets, profile, weighIns, units] = await Promise.all([
      db.workouts.filter(({ deletedAt }) => deletedAt === null).toArray(),
      db.workoutSets.where('exerciseId').equals(exerciseId).toArray(),
      currentProfile(db),
      liveBodyMetrics(db),
      weightUnits.all(),
    ])
    return {
      standing: strengthStanding({
        exerciseId,
        workouts,
        sets,
        profile: profile ?? null,
        weighIns,
        today: day,
      }),
      unit: units.get(exerciseId) ?? 'kg',
    }
  }, [exerciseId, day])
  return useLiveQuery(read)
}
