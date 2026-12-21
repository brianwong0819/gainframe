import {
  domainConfig,
  estimateDurationS,
  exerciseLogType,
  type Exercise,
  type PlanItem,
  type PlanTemplate,
  restSeconds,
} from '@gainframe/shared'

import { findLibraryEntry } from '../exercises/library'

// A planned day is estimated to the nearest five minutes.
const ESTIMATE_STEP_S = 5 * 60

type EstimatedItem = Pick<PlanItem, 'exerciseId' | 'restS' | 'targetSets' | 'supersetGroup'>

// The rest a plan item gets in a workout: its own, else its exercise's default.
export function itemRestS(
  item: Pick<EstimatedItem, 'exerciseId' | 'restS'>,
  custom: readonly Exercise[],
): number {
  return restSeconds(item.restS, findLibraryEntry(item.exerciseId, custom)?.defaultRestS ?? null)
}

// A rough length for a planned day in seconds, to the nearest five minutes and
// at least five; 0 for a day without exercises.
export function estimateDayS(items: readonly EstimatedItem[], custom: readonly Exercise[]): number {
  const seconds = estimateDurationS(
    items.map((item) => {
      // A hold takes its first time and a cardio bout its first time with no
      // rest after it, as a new set starts (`nextTimedValues`).
      const entry = findLibraryEntry(item.exerciseId, custom)
      const logType = entry === undefined ? 'weight_reps' : exerciseLogType(entry)
      const { firstHoldS, firstCardioS } = domainConfig.timedSet
      return {
        sets: item.targetSets,
        restS: logType === 'cardio' ? 0 : itemRestS(item, custom),
        supersetGroup: item.supersetGroup,
        ...(logType === 'weight_reps'
          ? {}
          : { workS: logType === 'cardio' ? firstCardioS : firstHoldS }),
      }
    }),
  )
  if (seconds === 0) return 0
  return Math.max(1, Math.round(seconds / ESTIMATE_STEP_S)) * ESTIMATE_STEP_S
}

// The shortest and longest estimated day of a template, in seconds. Template
// items take their exercise's default rest and form no supersets.
export function estimateTemplateS(template: PlanTemplate): { min: number; max: number } {
  const days = template.days.map((day) =>
    estimateDayS(
      day.items.map((item) => ({ ...item, restS: null, supersetGroup: null })),
      [],
    ),
  )
  return { min: Math.min(...days), max: Math.max(...days) }
}
