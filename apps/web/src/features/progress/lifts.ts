import {
  addDays,
  exerciseLogType,
  type LocalDate,
  type PlateauVerdict,
  plateauVerdict,
  type StrengthMeasure,
  type StrengthPoint,
  type TimedPoint,
  timedHistory,
} from '@gainframe/shared'

import { findLibraryEntry, type LibraryEntry } from '@/features/exercises/library'
import { isBodyweight } from '@/features/workout/exercise-info'

import { compareLifts } from './lift-order'
import { recentSpan, SPAN_DAYS, type StrengthData, strengthSpan } from './use-strength'

export interface Lift {
  entry: LibraryEntry
  measure: StrengthMeasure
  points: StrengthPoint[]
  // Workouts in the last twelve weeks, for the order.
  recent: number
  // The plateau verdict and its whole weeks; null while the lift is not flat.
  stalled: (PlateauVerdict & { weeks: number }) | null
}

/**
 * The exercises done in the log: the stalled ones first (M4-20), then the most
 * trained in the last twelve weeks. The strength card, Today's stalled-lift
 * card and the coach's starter questions read them, so they name the same lift.
 */
export function lifts(data: StrengthData, today: LocalDate): Lift[] {
  const ids = new Set(
    data.sets.filter((set) => set.kind !== 'warmup').map(({ exerciseId }) => exerciseId),
  )
  return [...ids]
    .flatMap((id): Lift[] => {
      const entry = findLibraryEntry(id, data.custom)
      if (entry === undefined) return []
      const measure = isBodyweight(entry.equipment) ? 'reps' : 'e1rm'
      const { all, points } = strengthSpan(data, id, measure, today)
      if (all.length === 0) return []
      const start = addDays(today, 1 - SPAN_DAYS)
      const recent = all.filter(({ localDate }) => localDate >= start).length
      const verdict = plateauVerdict({ log: data, exercise: entry, points: all, today })
      const stalled =
        verdict === null ? null : { ...verdict, weeks: Math.floor(verdict.plateau.days / 7) }
      return [{ entry, measure, points, recent, stalled }]
    })
    .toSorted(compareLifts)
}

export interface TimedLift {
  entry: LibraryEntry
  logType: 'duration' | 'cardio'
  points: TimedPoint[]
  // Workouts in the last twelve weeks, for the order.
  recent: number
}

/**
 * The holds and cardio exercises done in the log, the most trained in the last
 * twelve weeks first. The strength card lists them after the lifts; nothing
 * else reads them, as they have no plateau and are not strength.
 */
export function timedLifts(data: StrengthData, today: LocalDate): TimedLift[] {
  const ids = new Set(data.sets.map(({ exerciseId }) => exerciseId))
  const start = addDays(today, 1 - SPAN_DAYS)
  return [...ids]
    .flatMap((id): TimedLift[] => {
      const entry = findLibraryEntry(id, data.custom)
      if (entry === undefined) return []
      const logType = exerciseLogType(entry)
      if (logType === 'weight_reps') return []
      const { all, points } = recentSpan(
        timedHistory({ exerciseId: id, logType, workouts: data.workouts, sets: data.sets }),
        today,
      )
      if (all.length === 0) return []
      const recent = all.filter(({ localDate }) => localDate >= start).length
      return [{ entry, logType, points, recent }]
    })
    .toSorted(
      (a, b) =>
        b.recent - a.recent ||
        (b.points.at(-1)?.localDate ?? '').localeCompare(a.points.at(-1)?.localDate ?? ''),
    )
}
