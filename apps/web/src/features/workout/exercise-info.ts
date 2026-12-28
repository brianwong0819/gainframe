import {
  BUILT_IN_EXERCISES,
  type Equipment,
  type Exercise,
  type LogType,
  displayWeight,
  type MuscleGroup,
  type WeightUnit,
  type WorkoutSet,
} from '@gainframe/shared'

// `muscle` is null only for an exercise that cannot be found. `logType` is
// left out for weight and reps (`exerciseLogType`).
export type ExerciseInfo = Pick<Exercise, 'nameZh' | 'nameEn' | 'equipment'> & {
  muscle: MuscleGroup | null
  logType?: LogType | undefined
}

const builtIns = new Map<string, ExerciseInfo>(
  BUILT_IN_EXERCISES.map((exercise) => [exercise.id, exercise]),
)

const unknown: ExerciseInfo = { nameZh: null, nameEn: null, equipment: 'other', muscle: null }

// A built-in exercise, or one of the user's own. `custom` includes deleted
// exercises, so a workout keeps the names of exercises deleted since.
export function findExercise(id: string, custom: readonly Exercise[]): ExerciseInfo {
  return builtIns.get(id) ?? custom.find((exercise) => exercise.id === id) ?? unknown
}

// A stored weight in `unit` as a plain number: 60, 62.5, 1.25, 4.5, 135.5.
export function formatWeight(kg: number, unit: WeightUnit): string {
  return String(displayWeight(kg, unit))
}

// Whether the panel asks for a set's weight before completing it: an exercise
// that is always loaded, never done before, still without a weight. Machines are
// among them, since a stack or a sled has one; bands and other equipment may not.
export function asksWeight(
  { equipment, logType = 'weight_reps' }: ExerciseInfo,
  set: WorkoutSet,
  slot: { sets: readonly WorkoutSet[]; previous: readonly WorkoutSet[] },
): boolean {
  return (
    set.weightKg === 0 &&
    logType === 'weight_reps' &&
    ['barbell', 'dumbbell', 'machine', 'cable', 'kettlebell'].includes(equipment) &&
    slot.previous.length === 0 &&
    slot.sets.every(({ completedAt }) => completedAt === null)
  )
}

export function isBodyweight(equipment: Equipment): boolean {
  return equipment === 'bodyweight'
}

// A set's weight as the workout shows it: "62.5", "+10" for load added to a
// bodyweight exercise, or `bodyweightLabel` for bodyweight alone.
export function formatSetWeight(
  kg: number,
  unit: WeightUnit,
  bodyweight: boolean,
  bodyweightLabel: string,
): string {
  if (!bodyweight) return formatWeight(kg, unit)
  return kg === 0 ? bodyweightLabel : `+${formatWeight(kg, unit)}`
}
