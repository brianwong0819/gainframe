import { domainConfig } from '../config.ts'
import type { BuiltInExercise, Exercise } from '../schemas/exercise.ts'
import { exerciseLogType } from './workout.ts'

// What the ranking reads of an exercise. A custom exercise has no `mechanic`,
// so its movement is compared by its muscles alone.
export type SwapExercise = Pick<Exercise, 'id' | 'muscle' | 'secondaryMuscles' | 'equipment'> & {
  mechanic?: BuiltInExercise['mechanic']
  logType?: Exercise['logType'] | undefined
}

// How alike two exercises of the same primary muscle move, from 0 to 1: the
// share of secondary muscles they have in common, and 0 for a compound beside
// an isolation exercise. A row and a pulldown both train the back, but the row
// also works the shoulders.
function movementLikeness(a: SwapExercise, b: SwapExercise): number {
  if (a.mechanic !== undefined && b.mechanic !== undefined && a.mechanic !== b.mechanic) return 0
  const all = new Set([...a.secondaryMuscles, ...b.secondaryMuscles])
  if (all.size === 0) return 1
  const shared = a.secondaryMuscles.filter((muscle) => b.secondaryMuscles.includes(muscle))
  return shared.length / all.size
}

/**
 * The exercises to offer in place of `exercise` when its machine is taken
 * (M9-08), best first: the same primary muscle, logged the same way and not in
 * `inWorkout`. Each is scored on a similar movement, on having been trained
 * before and on other equipment (`domainConfig.exerciseSwap`); equipment
 * already offered counts less, so the list does not depend on one more rack
 * being free. Equal scores put the most recently trained first, then keep the
 * library's order. `lastTrained` holds when each exercise was last trained, as
 * an instant.
 */
export function swapCandidates<T extends SwapExercise>(input: {
  exercise: SwapExercise
  library: readonly T[]
  inWorkout: ReadonlySet<string>
  lastTrained: ReadonlyMap<string, string>
}): T[] {
  const { exercise, library, inWorkout, lastTrained } = input
  const { options, score } = domainConfig.exerciseSwap
  const left = library
    .filter(
      (other) =>
        other.id !== exercise.id &&
        other.muscle === exercise.muscle &&
        exerciseLogType(other) === exerciseLogType(exercise) &&
        !inWorkout.has(other.id),
    )
    .map((other) => ({
      other,
      trainedAt: lastTrained.get(other.id) ?? '',
      points:
        score.movement * movementLikeness(exercise, other) +
        (lastTrained.has(other.id) ? score.trained : 0) +
        (other.equipment === exercise.equipment ? 0 : score.otherEquipment),
    }))
    .toSorted((a, b) => b.trainedAt.localeCompare(a.trainedAt))
  const offered: T[] = []
  while (offered.length < options && left.length > 0) {
    const points = left.map(
      (candidate) =>
        candidate.points -
        (offered.some(({ equipment }) => equipment === candidate.other.equipment)
          ? score.repeatedEquipment
          : 0),
    )
    const [best] = left.splice(points.indexOf(Math.max(...points)), 1)
    if (best !== undefined) offered.push(best.other)
  }
  return offered
}
