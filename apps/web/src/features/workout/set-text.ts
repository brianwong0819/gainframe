'use client'

import { SEPARATOR } from '@/i18n/keep-together'
import {
  distanceUnitFor,
  exerciseLogType,
  formatClock,
  fromMeters,
  type WeightUnit,
  type WorkoutSet,
} from '@gainframe/shared'
import { useTranslations } from 'next-intl'

import { type ExerciseInfo, formatSetWeight, isBodyweight } from './exercise-info'

// What a set's one-line text is made of.
export type SetFigures = Pick<WorkoutSet, 'weightKg' | 'reps' | 'durationS' | 'distanceM' | 'level'>

export interface SetText {
  // The column headings after "set" and "last", with their units.
  headings: string[]
  // A set's figures under those headings.
  cells: (set: SetFigures) => string[]
  // Last time's set in the narrow "last" column: "62.5×8", "+10×0:45", "20:00·2.1".
  compact: (set: WorkoutSet) => string
  // What the complete button logs: "62.5 kg × 8", "0:45", "20:00 · 2.1 km · L8".
  full: (set: SetFigures) => string
}

// "Set 2" or "Warm-up 2": warm-ups are numbered apart (`numberSets`).
export function setName(
  { warmUp, n }: { warmUp: boolean; n: number },
  t: ReturnType<typeof useTranslations<'workout'>>,
): string {
  return `${t(warmUp ? 'warmUp' : 'colSet')} ${String(n)}`
}

// How a set of `exercise` reads in the set table and the panel, by the
// exercise's log type (M1-14). A hold's weight is added load, as for a
// bodyweight exercise; cardio has no weight, and its distance follows the
// exercise's unit system (`distanceUnitFor`).
export function useSetText(exercise: ExerciseInfo, unit: WeightUnit): SetText {
  return setTextFor(exercise, unit, useTranslations('workout'))
}

// `useSetText` for a list of exercises, where a hook per exercise cannot be called.
export function setTextFor(
  exercise: ExerciseInfo,
  unit: WeightUnit,
  t: ReturnType<typeof useTranslations<'workout'>>,
): SetText {
  const logType = exerciseLogType(exercise)
  const added = isBodyweight(exercise.equipment) || logType === 'duration'
  const unitLabel = t(`unit.${unit}`)
  const distanceUnit = distanceUnitFor(unit)
  const weight = (kg: number) => formatSetWeight(kg, unit, added, t('bodyweight'))
  const weightWithUnit = (kg: number) => (kg > 0 ? `${weight(kg)} ${unitLabel}` : weight(kg))
  const clock = (set: SetFigures) => formatClock(set.durationS ?? 0)
  const distance = (set: SetFigures) =>
    set.distanceM === null ? null : String(fromMeters(set.distanceM, distanceUnit))
  const dash = t('lastNone')

  switch (logType) {
    case 'weight_reps':
      return {
        headings: [`${added ? t('colLoad') : t('colWeight')} ${unitLabel}`, t('colReps')],
        cells: (set) => [weight(set.weightKg), String(set.reps)],
        compact: (set) => `${weight(set.weightKg)}×${String(set.reps)}`,
        full: (set) => `${weightWithUnit(set.weightKg)} × ${String(set.reps)}`,
      }
    case 'duration':
      return {
        headings: [`${t('colLoad')} ${unitLabel}`, t('colTime')],
        cells: (set) => [weight(set.weightKg), clock(set)],
        compact: (set) => (set.weightKg > 0 ? `${weight(set.weightKg)}×${clock(set)}` : clock(set)),
        full: (set) =>
          set.weightKg > 0 ? `${weightWithUnit(set.weightKg)} × ${clock(set)}` : clock(set),
      }
    case 'cardio':
      return {
        headings: [t('colTime'), t(`distanceUnit.${distanceUnit}`), t('colLevel')],
        cells: (set) => [
          clock(set),
          distance(set) ?? dash,
          set.level === null ? dash : String(set.level),
        ],
        compact: (set) => [clock(set), distance(set)].filter((part) => part !== null).join('·'),
        full: (set) =>
          [
            clock(set),
            set.distanceM === null
              ? null
              : `${distance(set) ?? ''} ${t(`distanceUnit.${distanceUnit}`)}`,
            set.level === null ? null : t('levelValue', { level: set.level }),
          ]
            .filter((part) => part !== null)
            .join(SEPARATOR),
      }
  }
}
