import type { Plan, PlanDay, PlanItem } from '../schemas/plan.ts'
import type { Workout, WorkoutExercise, WorkoutSet } from '../schemas/workout.ts'
import { moveItem, type PositionChange } from './superset.ts'
import { cutShort } from './workout.ts'

// The latest finished workout that followed one of a plan's live days;
// undefined when there is none. `days` are the plan's days.
export function latestPlanWorkout(
  days: readonly PlanDay[],
  workouts: readonly Workout[],
): Workout | undefined {
  const ids = new Set(days.filter((day) => day.deletedAt === null).map(({ id }) => id))
  return workouts
    .filter(
      ({ deletedAt, endedAt, planDayId }) =>
        deletedAt === null && endedAt !== null && planDayId !== null && ids.has(planDayId),
    )
    .reduce<Workout | undefined>(
      (latest, workout) =>
        latest !== undefined && Date.parse(latest.startedAt) >= Date.parse(workout.startedAt)
          ? latest
          : workout,
      undefined,
    )
}

// The day of a plan to train next: the day after the one followed by the plan's
// latest finished workout, wrapping round to the first day, or that same day
// again when the workout was cut short (`cutShort`). The rotation follows what
// was done, not the weekday, so a missed day just moves to the next session.
// `days` are the plan's days; deleted days are skipped, and a workout that
// followed a deleted day does not count. `slots` and `sets` are the workouts',
// of which only the latest one's are read. Undefined when the plan has no days.
export function nextPlanDay(
  days: readonly PlanDay[],
  workouts: readonly Workout[],
  slots: readonly WorkoutExercise[],
  sets: readonly WorkoutSet[],
): PlanDay | undefined {
  const rotation = days
    .filter((day) => day.deletedAt === null)
    .toSorted((a, b) => a.position - b.position)
  const latest = latestPlanWorkout(days, workouts)
  if (latest === undefined) return rotation[0]
  const index = rotation.findIndex(({ id }) => id === latest.planDayId)
  const ofLatest = ({ workoutId }: { workoutId: string }) => workoutId === latest.id
  const again = cutShort(slots.filter(ofLatest), sets.filter(ofLatest)) !== null
  return rotation[again ? index : (index + 1) % rotation.length]
}

// Moves a day of a plan one step up (-1) or down (1) in its rotation. `days` are
// the plan's days; deleted days are skipped. Returns only the days whose
// position changes (none when the day cannot move that way).
export function movePlanDay(
  days: readonly PlanDay[],
  id: string,
  direction: -1 | 1,
): PositionChange[] {
  const rotation = days
    .filter((day) => day.deletedAt === null)
    .map((day) => ({ id: day.id, position: day.position, supersetGroup: null }))
  return moveItem(rotation, id, direction)
}

export type PlanItemValues = Pick<
  PlanItem,
  | 'exerciseId'
  | 'position'
  | 'supersetGroup'
  | 'targetSets'
  | 'repsMin'
  | 'repsMax'
  | 'restS'
  | 'note'
>

// A finished workout as the items of a new plan day: each exercise in order,
// with as many target sets as completed working or failure sets, and the range
// of their reps as the rep range. Warm-ups, drop sets and sets not done are
// left out, and so is an exercise with none of those sets.
export function planItemsFromWorkout(
  slots: readonly WorkoutExercise[],
  sets: readonly WorkoutSet[],
): PlanItemValues[] {
  return slots
    .filter((slot) => slot.deletedAt === null)
    .toSorted((a, b) => a.position - b.position)
    .flatMap((slot) => {
      const reps = sets
        .filter(
          (set) =>
            set.workoutExerciseId === slot.id &&
            set.deletedAt === null &&
            set.completedAt !== null &&
            (set.kind === 'working' || set.kind === 'failure'),
        )
        .map((set) => Math.min(100, Math.max(1, set.reps)))
      if (reps.length === 0) return []
      return [
        {
          exerciseId: slot.exerciseId,
          supersetGroup: slot.supersetGroup,
          targetSets: Math.min(20, reps.length),
          repsMin: Math.min(...reps),
          repsMax: Math.max(...reps),
          restS: slot.restS,
          note: slot.planNote,
        },
      ]
    })
    .map((item, position) => ({ ...item, position }))
}

// The active plan: of the live plans, the one made active most recently.
// Undefined when no live plan has been made active.
export function activePlanOf(plans: readonly Plan[]): Plan | undefined {
  return plans.reduce<Plan | undefined>((latest, plan) => {
    if (plan.deletedAt !== null || plan.activatedAt === null) return latest
    return latest?.activatedAt != null && latest.activatedAt >= plan.activatedAt ? latest : plan
  }, undefined)
}
