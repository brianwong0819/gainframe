import {
  addDays,
  type LocalDate,
  type PlateauVerdict,
  plateauVerdict,
  type StrengthMeasure,
  type StrengthPoint,
} from '@gainframe/shared'

import { findLibraryEntry, type LibraryEntry } from '@/features/exercises/library'
import { isBodyweight } from '@/features/workout/exercise-info'

import { compareLifts } from './lift-order'
import { SPAN_DAYS, type StrengthData, strengthSpan } from './use-strength'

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
