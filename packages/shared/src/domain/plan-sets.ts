import { BUILT_IN_EXERCISES } from '../built-in-exercises.ts'
import { domainConfig } from '../config.ts'
import type { Exercise } from '../schemas/exercise.ts'
import type { Plan, PlanDay, PlanItem } from '../schemas/plan.ts'
import type { LocalDate } from '../schemas/row.ts'
import type { Workout, WorkoutSet } from '../schemas/workout.ts'
import { daysBetween } from './body-weight.ts'
import type { TrainedMuscle } from './muscle-volume.ts'
import { activePlanOf } from './plan.ts'
import { supersetMembers } from './superset.ts'
import { exerciseLogType } from './workout.ts'

export interface PlanSetChange {
  itemId: string
  fromSets: number
  toSets: number
}

// A change with the names a card shows before the tap.
export interface PlanSetSuggestion extends PlanSetChange {
  dayName: string
  exerciseId: string
}

/**
 * What the advice "do more sets of this muscle" means for the current plan.
 * `add`: the plan items to raise. `ahead`: the plan already asks for enough
 * more sets of an exercise than its recent workouts did (`recentSets`, 0 when
 * it was not trained), so the next step is to do them, not to add more.
 */
export type PlanSetAdvice =
  | { kind: 'add'; changes: PlanSetSuggestion[] }
  | {
      kind: 'ahead'
      dayName: string
      exerciseId: string
      plannedSets: number
      recentSets: number
    }

const builtInsById = new Map(BUILT_IN_EXERCISES.map((exercise) => [exercise.id, exercise]))

/**
 * Turns `addSets` more sets a week of `muscle` into changes to the current plan
 * (M9-06, "Advice into the plan" in docs/design/progress.md), or null without a
 * current plan, without an exercise in it whose primary muscle is `muscle`, or
 * when none of them has room. `exerciseId` is the exercise the advice is about
 * and is taken first; `from` to `to` are the days the advice was judged from.
 *
 * The plan counts sets a workout, so the weekly sets are divided by how many
 * times a week the user got through the plan's days. Planned sets beyond the
 * recent ones (`recentSets`) are still to be trained and count towards the
 * advice; once they cover `pendingShare` of it the answer is `ahead`. That keeps
 * the advice from being added again right after it was applied: the average
 * catches up only once most of those workouts hold the extra sets.
 */
export function planSetAdvice(input: {
  muscle: TrainedMuscle
  exerciseId: string
  addSets: number
  from: LocalDate
  to: LocalDate
  plans: readonly Plan[]
  planDays: readonly PlanDay[]
  planItems: readonly PlanItem[]
  // The user's own exercises.
  custom: readonly Exercise[]
  workouts: readonly Pick<Workout, 'id' | 'localDate' | 'planDayId' | 'endedAt' | 'deletedAt'>[]
  sets: readonly Pick<
    WorkoutSet,
    'workoutId' | 'exerciseId' | 'kind' | 'completedAt' | 'deletedAt'
  >[]
}): PlanSetAdvice | null {
  const { perExercise, exercises, maxSets, pendingShare } = domainConfig.planSets
  const plan = activePlanOf(input.plans)
  if (plan === undefined) return null
  const customById = new Map(input.custom.map((exercise) => [exercise.id, exercise]))
  const trains = (exerciseId: string) => {
    const exercise = builtInsById.get(exerciseId) ?? customById.get(exerciseId)
    return exercise?.muscle === input.muscle && exerciseLogType(exercise) !== 'cardio'
  }
  // A workout given up after its warm-up is not a round of the plan.
  const started = new Set(input.sets.filter(isDone).map(({ workoutId }) => workoutId))
  const trained = new Set(
    input.sets.filter((set) => isDone(set) && set.kind !== 'warmup').map((set) => set.workoutId),
  )
  // The plan day each finished workout of those days followed.
  const finished = new Map(
    input.workouts
      .filter(
        ({ id, localDate, endedAt, deletedAt }) =>
          deletedAt === null &&
          endedAt !== null &&
          (trained.has(id) || !started.has(id)) &&
          localDate >= input.from &&
          localDate <= input.to,
      )
      .map(({ id, planDayId }) => [id, planDayId]),
  )
  const recentSetsOf = recentSets(finished, input.sets)
  const days = input.planDays.filter((day) => day.planId === plan.id && day.deletedAt === null)
  const weeks = (daysBetween(input.from, input.to) + 1) / 7
  const roundsAWeek = finished.size / weeks / days.length
  const wanted = roundsAWeek > 0 ? Math.ceil(input.addSets / roundsAWeek) : input.addSets

  // Items in rotation order, the advice's own exercise first.
  const candidates = days
    .toSorted((a, b) => a.position - b.position)
    .flatMap((day) => {
      const items = input.planItems
        .filter((item) => item.planDayId === day.id && item.deletedAt === null)
        .toSorted((a, b) => a.position - b.position)
      return items
        .filter((item) => trains(item.exerciseId))
        .map((item) => ({
          item,
          dayName: day.name,
          recent: recentSetsOf(item, items),
          standalone: supersetMembers(items, item.id).length === 1,
        }))
    })
    .toSorted(
      (a, b) =>
        Number(b.item.exerciseId === input.exerciseId) -
        Number(a.item.exerciseId === input.exerciseId),
    )

  // The sets the plan asks for beyond the recent ones, which the next workouts
  // bring without a change.
  const pending = candidates.filter(({ item, recent }) => item.targetSets > recent)
  const pendingSets = pending.reduce((sum, { item, recent }) => sum + item.targetSets - recent, 0)
  const changes: PlanSetSuggestion[] = []
  if (pendingSets < wanted * pendingShare) {
    let left = wanted - pendingSets
    const raised = new Set(
      pending.filter(({ standalone }) => standalone).map(({ item }) => item.id),
    )
    for (const { item, dayName, recent, standalone } of candidates) {
      if (!standalone || (raised.size >= exercises && !raised.has(item.id))) continue
      // A user who already does more than planned gets the sets on top of that.
      const current = Math.max(item.targetSets, recent)
      const add = Math.min(left, Math.min(recent + perExercise, maxSets) - current)
      if (add <= 0) continue
      changes.push({
        itemId: item.id,
        dayName,
        exerciseId: item.exerciseId,
        fromSets: item.targetSets,
        toSets: current + add,
      })
      raised.add(item.id)
      left -= add
    }
  }
  if (changes.length > 0) return { kind: 'add', changes }
  const [ahead] = pending
  if (ahead === undefined) return null
  return {
    kind: 'ahead',
    dayName: ahead.dayName,
    exerciseId: ahead.item.exerciseId,
    plannedSets: ahead.item.targetSets,
    recentSets: ahead.recent,
  }
}

type LoggedSet = Parameters<typeof planSetAdvice>[0]['sets'][number]
const isDone = (set: LoggedSet) => set.deletedAt === null && set.completedAt !== null

// The average sets an item had in a finished workout from `from` to `to`:
// working and failure sets, the ones `targetSets` plans, rounded to whole sets.
// Over the workouts of its plan day, a workout that skipped the exercise
// included, or over those with the exercise when none followed that day. An
// exercise listed twice in a day shares its sets by what each item plans.
function recentSets(
  finished: ReadonlyMap<string, string | null>,
  sets: readonly LoggedSet[],
): (item: PlanItem, dayItems: readonly PlanItem[]) => number {
  return ({ exerciseId, planDayId, targetSets }, dayItems) => {
    const byWorkout = new Map<string, number>()
    for (const set of sets) {
      if (set.exerciseId !== exerciseId || !finished.has(set.workoutId)) continue
      if (!isDone(set)) continue
      if (set.kind !== 'working' && set.kind !== 'failure') continue
      byWorkout.set(set.workoutId, (byWorkout.get(set.workoutId) ?? 0) + 1)
    }
    const ofDay = [...finished].filter(([, dayId]) => dayId === planDayId).map(([id]) => id)
    const workouts = ofDay.length > 0 ? ofDay : [...byWorkout.keys()]
    if (workouts.length === 0) return 0
    const total = workouts.reduce((sum, id) => sum + (byWorkout.get(id) ?? 0), 0)
    const planned = dayItems
      .filter((item) => item.exerciseId === exerciseId)
      .reduce((sum, item) => sum + item.targetSets, 0)
    return Math.round((total / workouts.length) * (targetSets / planned))
  }
}
