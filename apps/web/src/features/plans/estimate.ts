import {
  domainConfig,
  estimateDurationS,
  exerciseLogType,
  lighterSets,
  type Exercise,
  type PlanItem,
  type PlanTemplate,
  type WorkoutSet,
  restSeconds,
  warmUpRestS,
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

// The rest and work time of an item's sets in an estimate. A hold takes its
// first time and a cardio bout its first time with no rest after it, as a new
// set starts (`nextTimedValues`); a lifting set takes `domainConfig.setWorkS`.
function timedItem(
  item: Pick<EstimatedItem, 'exerciseId' | 'restS'>,
  custom: readonly Exercise[],
): { restS: number; workS?: number } {
  const entry = findLibraryEntry(item.exerciseId, custom)
  const logType = entry === undefined ? 'weight_reps' : exerciseLogType(entry)
  if (logType === 'weight_reps') return { restS: itemRestS(item, custom) }
  const { firstHoldS, firstCardioS } = domainConfig.timedSet
  return logType === 'cardio'
    ? { restS: 0, workS: firstCardioS }
    : { restS: itemRestS(item, custom), workS: firstHoldS }
}

// A rough length for a planned day in seconds, to the nearest five minutes and
// at least five; 0 for a day without exercises. A `lighter` day does half the
// sets (M9-10).
export function estimateDayS(
  items: readonly EstimatedItem[],
  custom: readonly Exercise[],
  lighter = false,
): number {
  const seconds = estimateDurationS(
    items.map((item) => ({
      sets: lighter ? lighterSets(item.targetSets) : item.targetSets,
      supersetGroup: item.supersetGroup,
      ...timedItem(item, custom),
    })),
  )
  if (seconds === 0) return 0
  return Math.max(1, Math.round(seconds / ESTIMATE_STEP_S)) * ESTIMATE_STEP_S
}

interface RemainingSlot {
  slot: Pick<EstimatedItem, 'exerciseId' | 'restS' | 'supersetGroup'>
  sets: readonly Pick<WorkoutSet, 'completedAt' | 'durationS' | 'kind'>[]
}

// The time left in a workout, in seconds: its sets not done yet. A hold or
// cardio set counts its own time, or its first time while it has none; the rest
// after a warm-up is short.
export function estimateRemainingS(
  slots: readonly RemainingSlot[],
  custom: readonly Exercise[],
): number {
  return estimateDurationS(
    slots.flatMap(({ slot, sets }) => {
      const { restS, workS } = timedItem(slot, custom)
      const toDo = sets.filter((set) => set.completedAt === null)
      const open = toDo.filter(({ kind }) => kind !== 'warmup')
      // Warm-ups are done before a superset's rounds, on their own.
      const warmUps = {
        sets: toDo.length - open.length,
        supersetGroup: null,
        restS: warmUpRestS(restS),
      }
      const item = { sets: open.length, supersetGroup: slot.supersetGroup, restS }
      if (workS === undefined || open.length === 0) return [warmUps, item]
      // The open sets' mean time, so that `sets × workS` is their total.
      const total = open.reduce(
        (sum, { durationS }) => sum + (durationS !== null && durationS > 0 ? durationS : workS),
        0,
      )
      return [warmUps, { ...item, workS: total / open.length }]
    }),
  )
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
