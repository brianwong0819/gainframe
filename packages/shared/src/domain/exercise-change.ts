import type { Exercise } from '../schemas/exercise.ts'
import { exerciseLogType } from './workout.ts'

type ChangedExercise = Pick<Exercise, 'id' | 'equipment'> & {
  logType?: Exercise['logType'] | undefined
}

/**
 * Whether sets logged under `from` can be put under `to` with their values as
 * they are (M1-35): another exercise, logged the same way. A bodyweight exercise
 * stores the added load, so its sets would claim another weight under a loaded
 * exercise, and the other way round; cardio stores no weight.
 */
export function takesSetsOf(to: ChangedExercise, from: ChangedExercise): boolean {
  const logType = exerciseLogType(to)
  return (
    to.id !== from.id &&
    logType === exerciseLogType(from) &&
    (logType === 'cardio' || (to.equipment === 'bodyweight') === (from.equipment === 'bodyweight'))
  )
}
