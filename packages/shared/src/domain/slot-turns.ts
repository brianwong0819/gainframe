import type { WorkoutExercise, WorkoutSet } from '../schemas/workout.ts'
import { withoutWarmUps } from './workout.ts'

/**
 * Which time in its workout each slot trains its exercise: 0 for the first
 * slot, 1 for the second (heavy sets first, lighter ones later). Slots count in
 * the order of the workout, those not started too, so a skipped heavy slot does
 * not make the light one the first; nor does one of the plan's slots removed
 * from the workout (or swapped away). A swap (M9-08) moves the later rounds of a
 * superset partner to a slot of their own, which keeps their rounds as
 * positions: a slot that starts past round 0 goes on with the turn before it.
 *
 * `sets` are all sets of the slots, deleted ones included: a slot whose first
 * set was deleted still starts at round 0.
 */
export function slotTurns(
  slots: readonly WorkoutExercise[],
  sets: readonly WorkoutSet[],
): Map<string, number> {
  const start = new Map<string, number>()
  for (const { workoutExerciseId: id, position } of sets) {
    start.set(id, Math.min(start.get(id) ?? position, position))
  }
  const turns = new Map<string, number>()
  const latest = new Map<string, number>()
  // An undone swap puts a slot like the removed one in its place.
  const replaced = (slot: WorkoutExercise) =>
    slots.some(
      (other) =>
        other.deletedAt === null &&
        other.workoutId === slot.workoutId &&
        other.exerciseId === slot.exerciseId &&
        other.position === slot.position,
    )
  const ordered = slots
    .filter((slot) => slot.deletedAt === null || (slot.repsMin !== null && !replaced(slot)))
    .toSorted((a, b) => a.position - b.position)
  for (const { id, workoutId, exerciseId } of ordered) {
    const key = `${workoutId} ${exerciseId}`
    const before = latest.get(key)
    const goesOn = (start.get(id) ?? 0) > 0
    const turn = before === undefined ? 0 : goesOn ? before : before + 1
    latest.set(key, turn)
    turns.set(id, turn)
  }
  return turns
}

/**
 * The sets one turn of an exercise compares with: those of the same turn in the
 * workouts that trained the exercise at least `turns` times, as today's does. A
 * workout with fewer is left out, because its only slot may have been either. An
 * exercise trained once today reads the first turn really done in each workout.
 * `slots` and `sets` are the exercise's, from any number of workouts.
 */
export function setsOfTurn(input: {
  slots: readonly WorkoutExercise[]
  sets: readonly WorkoutSet[]
  turn: number
  turns: number
}): WorkoutSet[] {
  const turnOf = slotTurns(input.slots, input.sets)
  const comparable = new Set(
    input.slots
      .filter(({ id }) => (turnOf.get(id) ?? -1) >= input.turns - 1)
      .map(({ workoutId }) => workoutId),
  )
  const wanted = new Map([...comparable].map((workoutId) => [workoutId, input.turn]))
  if (input.turns === 1) {
    const trained = new Map<string, number>()
    for (const set of withoutWarmUps(input.sets)) {
      const turn = turnOf.get(set.workoutExerciseId)
      if (set.completedAt === null || set.deletedAt !== null || turn === undefined) continue
      trained.set(set.workoutId, Math.min(trained.get(set.workoutId) ?? turn, turn))
    }
    for (const [workoutId, turn] of trained) wanted.set(workoutId, turn)
  }
  return input.sets.filter((set) => {
    const turn = turnOf.get(set.workoutExerciseId)
    return turn !== undefined && turn === wanted.get(set.workoutId)
  })
}
