'use client'

import {
  type LocalDate,
  standingHistory,
  type StandingInput,
  standingLift,
  type StandingPoint,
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

async function readLog(exerciseId: string): Promise<Omit<StandingInput, 'today'>> {
  const [workouts, sets, profile, weighIns] = await Promise.all([
    db.workouts.filter(({ deletedAt }) => deletedAt === null).toArray(),
    db.workoutSets.where('exerciseId').equals(exerciseId).toArray(),
    currentProfile(db),
    liveBodyMetrics(db),
  ])
  return { exerciseId, workouts, sets, profile: profile ?? null, weighIns }
}

/**
 * Where the user's best lately in an exercise sits among powerlifters, as of
 * `date` (today when left out), kept current; undefined while loading.
 */
export function useStanding(exerciseId: string, date?: LocalDate): StandingState | undefined {
  const [today] = useState(() => toLocalDate(new Date().toISOString(), deviceTimeZone()))
  const day = date ?? today
  const read = useCallback(async (): Promise<StandingState> => {
    const [log, units] = await Promise.all([readLog(exerciseId), weightUnits.all()])
    return {
      standing: strengthStanding({ ...log, today: day }),
      unit: units.get(exerciseId) ?? 'kg',
    }
  }, [exerciseId, day])
  return useLiveQuery(read)
}

/**
 * The standing on each workout day of the exercise, as chart points; empty for
 * an exercise without norms, undefined while loading.
 */
export function useStandingHistory(exerciseId: string | null): StandingPoint[] | undefined {
  const read = useCallback(
    async () =>
      exerciseId === null || standingLift(exerciseId) === null
        ? []
        : standingHistory(await readLog(exerciseId)),
    [exerciseId],
  )
  return useLiveQuery(read)
}
