import { domainConfig } from '../config.ts'
import type { ProgressionSetting } from '../schemas/progression-setting.ts'
import type { SetKind, WeightUnit, WorkoutSet } from '../schemas/workout.ts'
import { fromKg, stepToGrid, toKg } from './weight-unit.ts'
import { latestLive } from './live-rows.ts'

export interface RepRange {
  repsMin: number
  repsMax: number
}

// What earlier workouts of an exercise suggest for its sets today, by double
// progression. heavier: every working set reached the top of the range in
// each of the last `workouts` workouts at no lighter weight, so each one goes
// up one weight step (`step`, in `unit`) and back to the bottom of the range;
// `addedWeight` is what that adds to the heaviest set, less than a step from a
// weight between two steps (9 kg goes to 10 with a step of 2).
// moreReps: the same for a bodyweight exercise, which adds reps instead of
// load. building: last time reached the top, but only `done` of the `workouts`
// workouts in a row that confirm it, so nothing changes yet and the reason
// says how many are left; `then` is what follows once they are done. hold: a
// set missed the bottom of the range in each of the last `workouts` workouts,
// so the weight is kept. `sets` is last time's number of working sets and
// `reps` the rep count the reason names.
export type Progression =
  | {
      kind: 'heavier'
      sets: number
      reps: number
      workouts: number
      step: number
      addedWeight: number
      unit: WeightUnit
    }
  | { kind: 'moreReps'; sets: number; reps: number; workouts: number; addReps: number }
  | {
      kind: 'building'
      sets: number
      reps: number
      done: number
      workouts: number
      then: 'heavier' | 'moreReps'
    }
  | { kind: 'hold'; reps: number; workouts: number }
  | EaseBack

// Back after a break of `days` days (`easeBack` in training-break.ts): the
// `workout`th workout since then starts at `start` on the way to `target`, the
// top set before the break, in kg or, for a bodyweight exercise, in reps.
// `sets` are the sets before the break with that change.
export interface EaseBack {
  kind: 'easeBack'
  days: number
  workout: number
  measure: 'weight' | 'reps'
  start: number
  target: number
  sets: WorkoutSet[]
}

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

export function workingSets(sets: readonly WorkoutSet[]): WorkoutSet[] {
  return sets.filter((set) => isWorking(set.kind))
}

function missedBottom(sets: readonly WorkoutSet[], range: RepRange): boolean {
  return workingSets(sets).some((set) => set.reps < range.repsMin)
}

function heaviestKg(sets: readonly WorkoutSet[]): number {
  return Math.max(...sets.map((set) => set.weightKg))
}

function fewestReps(sets: readonly WorkoutSet[]): number {
  return Math.min(...sets.map((set) => set.reps))
}

// How many of `performances`, from the latest back, reached the top of the
// range with every working set in a row, each one at least as hard as the
// latest: no lighter, and for a bodyweight exercise no fewer reps, since its
// reps keep rising after each progression. A workout before the last weight
// increase is lighter, so it does not count towards the new weight.
function workoutsAtTop(
  performances: readonly (readonly WorkoutSet[])[],
  range: RepRange,
  bodyweight: boolean,
): number {
  const latest = workingSets(performances[0] ?? [])
  if (latest.length === 0) return 0
  let count = 0
  for (const performance of performances) {
    const working = workingSets(performance)
    if (working.length === 0 || working.some((set) => set.reps < range.repsMax)) break
    if (heaviestKg(working) < heaviestKg(latest)) break
    if (bodyweight && fewestReps(working) < fewestReps(latest)) break
    count += 1
  }
  return count
}

export type ProgressionChoice = Pick<ProgressionSetting, 'enabled' | 'topWorkouts'>

// The user's progression setting: the live row changed last, else on
// with the configured number of workouts.
export function latestProgressionSetting(rows: readonly ProgressionSetting[]): ProgressionChoice {
  const latest = latestLive(rows)
  return latest === undefined
    ? { enabled: true, topWorkouts: domainConfig.progression.topWorkouts }
    : { enabled: latest.enabled, topWorkouts: latest.topWorkouts }
}

// The rep range of an exercise without a plan's: the range a new plan item
// starts with.
export function defaultRepRange(): RepRange {
  const { repsMin, repsMax } = domainConfig.newPlanItem
  return { repsMin, repsMax }
}

// `performances` are the completed sets of the exercise in its latest
// workouts, the latest first (each one from `previousPerformance`); at least
// `topWorkouts` of them are needed to add weight. `range` is the plan's rep
// range, null outside a plan: the default range then decides when to add
// weight, but a missed bottom is not held against a target the user never
// set. `topWorkouts` is how many workouts in a row must reach the top before
// the weight goes up, so one barely finished workout does not add weight.
// Null when nothing changes from last time: no earlier workout, no working
// set, or only some sets at the top of the range.
export function progressionFor(input: {
  performances: readonly (readonly WorkoutSet[])[]
  range: RepRange | null
  bodyweight: boolean
  step: number
  unit: WeightUnit
  topWorkouts: number
}): Progression | null {
  const { performances, topWorkouts: workouts } = input
  const range = input.range ?? defaultRepRange()
  const working = workingSets(performances[0] ?? [])
  if (working.length === 0) return null
  const done = workoutsAtTop(performances, range, input.bodyweight)
  if (done > 0) {
    const sets = working.length
    const reps = range.repsMax
    if (done < workouts) {
      const then = input.bodyweight ? 'moreReps' : 'heavier'
      return { kind: 'building', sets, reps, done, workouts, then }
    }
    if (input.bodyweight) {
      const addReps = domainConfig.progression.bodyweightReps
      return { kind: 'moreReps', sets, reps, workouts, addReps }
    }
    const { step, unit } = input
    const heaviest = fromKg(heaviestKg(working), unit)
    const addedWeight = Math.round((stepToGrid(heaviest, step, 1) - heaviest) * 100) / 100
    return { kind: 'heavier', sets, reps, workouts, step, addedWeight, unit }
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
// After a break they are the sets `easeBack` worked out. Warm-up and drop
// sets, and every set under any other progression, are returned as they were.
export function progressedSets(
  previous: readonly WorkoutSet[],
  progression: Progression | null,
  range: RepRange,
): WorkoutSet[] {
  if (progression?.kind === 'easeBack') return progression.sets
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
      case 'building':
      case 'hold':
        return set
    }
  })
}
