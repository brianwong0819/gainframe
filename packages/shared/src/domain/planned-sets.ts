import { domainConfig } from '../config.ts'
import type { MuscleGroup } from '../schemas/exercise.ts'
import { type ExerciseMuscles, TRAINED_MUSCLES, type TrainedMuscle } from './muscle-volume.ts'

/**
 * The sets a week each muscle group gets from a plan's exercises, counted as
 * the muscle map counts done sets: 1 for the primary muscle, `secondaryShare`
 * for each secondary one. `items` are one rotation of the plan's `days`, of
 * which `daysPerWeek` are trained a week.
 */
export function plannedWeeklySets(
  items: readonly { exerciseId: string; targetSets: number }[],
  muscles: ExerciseMuscles,
  { days, daysPerWeek }: { days: number; daysPerWeek: number },
): Record<TrainedMuscle, number> {
  const { secondaryShare } = domainConfig.muscleVolume
  const weekly: Record<TrainedMuscle, number> = {
    chest: 0,
    back: 0,
    shoulders: 0,
    biceps: 0,
    triceps: 0,
    forearms: 0,
    quads: 0,
    hamstrings: 0,
    glutes: 0,
    calves: 0,
    core: 0,
  }
  const add = (muscle: MuscleGroup, sets: number) => {
    if (muscle !== 'full_body') weekly[muscle] += sets
  }
  for (const { exerciseId, targetSets } of items) {
    const exercise = muscles.get(exerciseId)
    if (!exercise) continue
    add(exercise.muscle, targetSets)
    for (const muscle of exercise.secondaryMuscles) add(muscle, targetSets * secondaryShare)
  }
  // Multiplied first: 7.5 sets at 2 of 3 days are then exactly 5, not just under.
  for (const muscle of TRAINED_MUSCLES) weekly[muscle] = (weekly[muscle] * daysPerWeek) / days
  return weekly
}
