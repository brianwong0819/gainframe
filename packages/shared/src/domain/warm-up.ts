import { domainConfig } from '../config.ts'
import type { Equipment, Exercise } from '../schemas/exercise.ts'
import type { WeightUnit, WorkoutSet } from '../schemas/workout.ts'
import { fromKg, toKg } from './weight-unit.ts'
import { exerciseLogType } from './workout.ts'

export type WarmUpValues = Pick<WorkoutSet, 'weightKg' | 'reps'>

/**
 * The warm-up sets before a first working set of `workingKg`, lightest first:
 * shares of the working weight (`domainConfig.warmUp.ramps`), each rounded down
 * to the weight step, at least the empty bar (`bar`, 0 without one), and always
 * lighter than the working weight. Empty for a light weight, which needs none. A
 * bodyweight exercise with added load warms up without the load. `muscleWarm`
 * takes the shorter ramp.
 */
export function warmUpRamp(input: {
  workingKg: number
  equipment: Equipment
  unit: WeightUnit
  step: number
  bar: number
  muscleWarm: boolean
}): WarmUpValues[] {
  const { workingKg, equipment, unit, step, bar } = input
  const { ramps, bodyweightReps } = domainConfig.warmUp
  const ramp = ramps.findLast(({ fromKg: least }) => workingKg >= least)
  const shares = input.muscleWarm ? ramp?.warm : ramp?.cold
  if (shares === undefined || shares.length === 0) return []
  if (equipment === 'bodyweight') {
    return input.muscleWarm ? [] : [{ weightKg: 0, reps: bodyweightReps }]
  }
  const working = fromKg(workingKg, unit)
  const least = Math.max(bar, step)
  const sets: WarmUpValues[] = []
  let heaviest = 0
  for (const { share, reps } of shares) {
    // The tolerance keeps a weight already on the step from losing one.
    const onStep = Math.floor((working * share) / step + 1e-6) * step
    const weight = Math.max(least, onStep)
    if (weight >= working || weight <= heaviest) continue
    heaviest = weight
    sets.push({ weightKg: toKg(weight, unit), reps })
  }
  return sets
}

export interface WarmUpSlot {
  exercise: Pick<Exercise, 'id' | 'muscle' | 'equipment'> & {
    logType?: Exercise['logType'] | undefined
  }
  // The slot's live sets in order.
  sets: readonly Pick<WorkoutSet, 'kind' | 'weightKg' | 'completedAt'>[]
}

/**
 * The warm-up sets to offer for one exercise of a workout (M9-09), from the
 * weight of its first set and its bar. `slots` are the workout's exercises in
 * order. None
 * once a set is done or a warm-up is there, without a weight, for a timed or
 * cardio exercise, and for an exercise that an earlier slot already covers.
 *
 * The muscle is warm when another exercise for it comes first in the workout
 * or already has a completed set (the user may do them in another order).
 */
export function warmUpOffer(input: {
  slots: readonly WarmUpSlot[]
  index: number
  unit: WeightUnit
  step: number
  // The weight of the bar in `unit` (`exerciseBar`), 0 without one.
  bar: number
}): WarmUpValues[] {
  const { slots, index, unit, step, bar } = input
  const slot = slots[index]
  const first = slot?.sets[0]
  if (slot === undefined || first === undefined || first.weightKg <= 0) return []
  if (exerciseLogType(slot.exercise) !== 'weight_reps') return []
  if (slot.sets.some(({ kind, completedAt }) => kind === 'warmup' || completedAt !== null)) {
    return []
  }
  const before = slots.filter(
    ({ exercise, sets }, other) =>
      other !== index &&
      exerciseLogType(exercise) !== 'cardio' &&
      (other < index ? sets.length > 0 : sets.some(({ completedAt }) => completedAt !== null)),
  )
  if (before.some(({ exercise }) => exercise.id === slot.exercise.id)) return []
  return warmUpRamp({
    workingKg: first.weightKg,
    equipment: slot.exercise.equipment,
    unit,
    step,
    bar,
    muscleWarm: before.some(({ exercise }) => exercise.muscle === slot.exercise.muscle),
  })
}

// The rest after a warm-up set, from the exercise's own rest: long enough to
// change the plates, never longer than the exercise's.
export function warmUpRestS(restS: number): number {
  return Math.min(restS, domainConfig.warmUp.restS)
}

export interface NumberedSet<S> {
  set: S
  warmUp: boolean
  // The set's number among the warm-ups or among the other sets, from 1, and
  // how many of them there are.
  n: number
  of: number
}

// An exercise's sets in order, warm-ups numbered apart, so that adding warm-ups
// leaves the first working set "set 1".
export function numberSets<S extends Pick<WorkoutSet, 'kind'>>(
  sets: readonly S[],
): NumberedSet<S>[] {
  const warmUps = sets.filter(({ kind }) => kind === 'warmup').length
  let warm = 0
  let other = 0
  return sets.map((set) => {
    const warmUp = set.kind === 'warmup'
    const n = warmUp ? (warm += 1) : (other += 1)
    return { set, warmUp, n, of: warmUp ? warmUps : sets.length - warmUps }
  })
}
