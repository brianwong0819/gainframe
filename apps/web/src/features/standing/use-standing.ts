'use client'

import {
  type BodyMetric,
  type LocalDate,
  type PlacedStanding,
  raisedStanding,
  standingExerciseIds,
  standingHistory,
  type StandingInput,
  standingLift,
  type StandingPoint,
  type StrengthStanding,
  strengthStanding,
  toLocalDate,
  type WeightUnit,
  type Workout,
} from '@gainframe/shared'
import { useCallback, useState } from 'react'

import { liveBodyMetrics } from '@/db/body-metrics'
import { db, weightUnits } from '@/db/client'
import { liveRows } from '@/db/live-rows'
import { currentProfile } from '@/db/profile'
import { useLiveQuery } from '@/db/use-live-query'
import { deviceTimeZone } from '@/i18n/time-zone'

export interface StandingState {
  // Null when there is nothing to compare (`strengthStanding`).
  standing: StrengthStanding | null
  unit: WeightUnit
}

type Log = Omit<StandingInput, 'exerciseId' | 'today' | 'weighIns'> & { weighIns: BodyMetric[] }

async function readLog(exerciseIds: readonly string[]): Promise<Log> {
  const [workouts, sets, profile, weighIns] = await Promise.all([
    liveRows(db.workouts),
    // One request a lift: `anyOf` walks a cursor row by row (L-092).
    Promise.all(exerciseIds.map((id) => db.workoutSets.where('exerciseId').equals(id).toArray())),
    currentProfile(db),
    liveBodyMetrics(db),
  ])
  return { workouts, sets: sets.flat(), profile: profile ?? null, weighIns }
}

/**
 * Where the user's best lately in an exercise sits among powerlifters today,
 * kept current; undefined while loading.
 */
export function useStanding(exerciseId: string): StandingState | undefined {
  const [today] = useState(() => toLocalDate(new Date().toISOString(), deviceTimeZone()))
  const read = useCallback(async (): Promise<StandingState> => {
    const [log, units] = await Promise.all([readLog([exerciseId]), weightUnits.all()])
    return {
      standing: strengthStanding({ ...log, exerciseId, today }),
      unit: units.get(exerciseId) ?? 'kg',
    }
  }, [exerciseId, today])
  return useLiveQuery(read)
}

/** The standing in an exercise if `workout` raised it (`raisedStanding`); undefined while loading. */
export function useRaisedStanding(
  exerciseId: string,
  workout: Workout,
): PlacedStanding | null | undefined {
  const read = useCallback(
    async () => raisedStanding({ ...(await readLog([exerciseId])), exerciseId, workout }),
    [exerciseId, workout],
  )
  return useLiveQuery(read)
}

export interface Standings {
  // The exercises with norms done lately, in the order of a meet.
  lifts: { exerciseId: string; standing: StrengthStanding; unit: WeightUnit }[]
  // Every live weigh-in, oldest first.
  weighIns: BodyMetric[]
}

/** Every exercise with a standing on `today`, from one read of the log; undefined while loading. */
export function useStandings(today: LocalDate): Standings | undefined {
  const read = useCallback(async (): Promise<Standings> => {
    const [log, units] = await Promise.all([readLog(standingExerciseIds), weightUnits.all()])
    return {
      lifts: standingExerciseIds.flatMap((exerciseId) => {
        const standing = strengthStanding({ ...log, exerciseId, today })
        return standing === null
          ? []
          : [{ exerciseId, standing, unit: units.get(exerciseId) ?? 'kg' }]
      }),
      weighIns: log.weighIns,
    }
  }, [today])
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
        : standingHistory({ ...(await readLog([exerciseId])), exerciseId }),
    [exerciseId],
  )
  return useLiveQuery(read)
}
