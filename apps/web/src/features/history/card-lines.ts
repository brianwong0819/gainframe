import type { ExerciseSummary, MuscleGroup } from '@gainframe/shared'

// The muscle groups a workout trained most, by completed sets of the
// exercises whose primary muscle they are, at most `count`.
export function mainMuscles(
  exercises: readonly ExerciseSummary[],
  muscleOf: (exerciseId: string) => MuscleGroup | null,
  count: number,
): MuscleGroup[] {
  const sets = new Map<MuscleGroup, number>()
  for (const { slot, setsDone } of exercises) {
    const muscle = setsDone === 0 ? null : muscleOf(slot.exerciseId)
    if (muscle !== null) sets.set(muscle, (sets.get(muscle) ?? 0) + setsDone)
  }
  return [...sets.entries()]
    .toSorted((a, b) => b[1] - a[1])
    .slice(0, count)
    .map(([muscle]) => muscle)
}
