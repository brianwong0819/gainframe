import { domainConfig } from '../config.ts'
import type { SetKind, WeightUnit, WorkoutSet } from '../schemas/workout.ts'
import { fromKg, stepToGrid, toKg } from './weight-unit.ts'

export interface RepRange {
  repsMin: number
  repsMax: number
}

// What earlier workouts of an exercise suggest for its sets today, by double
// progression. heavier: every working set reached the top of the range, so
// each one goes up one weight step (`step`, in `unit`) and back to the bottom
// of the range. moreReps: the same for a bodyweight exercise, which adds reps
// instead of load. hold: a set missed the bottom of the range in each of the
// last `domainConfig.progression.missedWorkouts` workouts, so the weight is
// kept. `sets` is last time's number of working sets, `reps` the rep count
// the reason names and `workouts` the number of workouts it looked back on.
export type Progression =
  | { kind: 'heavier'; sets: number; reps: number; step: number; unit: WeightUnit }
  | { kind: 'moreReps'; sets: number; reps: number; addReps: number }
  | { kind: 'hold'; reps: number; workouts: number }

// Warm-up and drop sets are not held to the rep range.
function isWorking(kind: SetKind): boolean {
  switch (kind) {
    case 'working':
    case 'failure':
      return true
    case 'warmup':
    case 'drop':
      return false
  }
}

function workingSets(sets: readonly WorkoutSet[]): WorkoutSet[] {
  return sets.filter((set) => isWorking(set.kind))
}

function missedBottom(sets: readonly WorkoutSet[], range: RepRange): boolean {
  return workingSets(sets).some((set) => set.reps < range.repsMin)
}

// The rep range of an exercise without a plan's: the range a new plan item
// starts with.
export function defaultRepRange(): RepRange {
  const { repsMin, repsMax } = domainConfig.newPlanItem
  return { repsMin, repsMax }
}

// `performances` are the completed sets of the exercise in its latest
// workouts, the latest first (each one from `previousPerformance`). `range` is
// the plan's rep range, null outside a plan: the default range then decides
// when to add weight, but a missed bottom is not held against a target the
// user never set. Null when nothing changes from last time: no earlier
// workout, no working set, or only some sets at the top of the range.
export function progressionFor(input: {
  performances: readonly (readonly WorkoutSet[])[]
  range: RepRange | null
  bodyweight: boolean
  step: number
  unit: WeightUnit
}): Progression | null {
  const { performances } = input
  const range = input.range ?? defaultRepRange()
  const working = workingSets(performances[0] ?? [])
  if (working.length === 0) return null
  if (working.every((set) => set.reps >= range.repsMax)) {
    const sets = working.length
    return input.bodyweight
      ? {
          kind: 'moreReps',
          sets,
          reps: range.repsMax,
          addReps: domainConfig.progression.bodyweightReps,
        }
      : { kind: 'heavier', sets, reps: range.repsMax, step: input.step, unit: input.unit }
  }
  const { missedWorkouts } = domainConfig.progression
  const recent = performances.slice(0, missedWorkouts)
  const missed = recent.every((sets) => missedBottom(sets, range))
  if (input.range !== null && recent.length === missedWorkouts && missed) {
    return { kind: 'hold', reps: range.repsMin, workouts: missedWorkouts }
  }
  return null
}

// Last time's sets as today's sets start from them: with a heavier
// progression each working set is one step heavier, on the unit's grid, at
// the bottom of `range`; with moreReps each working set has `addReps` more.
// Warm-up and drop sets, and every set under any other progression, are
// returned as they were.
export function progressedSets(
  previous: readonly WorkoutSet[],
  progression: Progression | null,
  range: RepRange,
): WorkoutSet[] {
  return previous.map((set) => {
    if (progression === null || !isWorking(set.kind)) return set
    switch (progression.kind) {
      case 'heavier': {
        const { step, unit } = progression
        const weightKg = toKg(stepToGrid(fromKg(set.weightKg, unit), step, 1), unit)
        return { ...set, weightKg, reps: range.repsMin }
      }
      case 'moreReps':
        return { ...set, reps: set.reps + progression.addReps }
      case 'hold':
        return set
    }
  })
}
