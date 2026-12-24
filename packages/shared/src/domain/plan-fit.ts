import { domainConfig } from '../config.ts'
import type { Exercise } from '../schemas/exercise.ts'
import type { FactCorrection } from '../schemas/fact-correction.ts'
import type { PlanDay, PlanItem } from '../schemas/plan.ts'
import type { LocalDate } from '../schemas/row.ts'
import type { Workout, WorkoutSet } from '../schemas/workout.ts'
import { latestCorrections } from './fact-corrections.ts'
import { trainingDays } from './learned-facts.ts'
import type { LowMuscle } from './low-muscle.ts'
import { median } from './median.ts'
import { exerciseMuscles, TRAINED_MUSCLES, type TrainedMuscle } from './muscle-volume.ts'
import { addDays } from './nutrition.ts'
import { weekDates } from './week.ts'
import { type PlanSetAdvice, planSetAdvice, type PlanSetSuggestion } from './plan-sets.ts'
import { plannedWeeklySets } from './planned-sets.ts'
import { supersetMembers } from './superset.ts'
import { exerciseLogType } from './workout.ts'

type LoggedWorkout = Pick<Workout, 'id' | 'localDate' | 'planDayId' | 'endedAt' | 'deletedAt'>
type LoggedSet = Pick<WorkoutSet, 'workoutId' | 'exerciseId' | 'kind' | 'completedAt' | 'deletedAt'>

export interface TrainingFrequency {
  daysPerWeek: number
  // `own`: the user set their training days; `log`: worked out from the
  // workouts; `assumed`: neither is known yet.
  basis: 'own' | 'log' | 'assumed'
}

/**
 * How many days a week the user trains: the days they set themselves, else the
 * median of the weeks "usual training days" is learned from. A week without a
 * workout is a break and does not count. Null while that fact is being learned.
 */
export function trainingFrequency(input: {
  today: LocalDate
  workouts: readonly LoggedWorkout[]
  sets: readonly LoggedSet[]
  corrections: readonly FactCorrection[]
}): TrainingFrequency | null {
  const own = latestCorrections(input.corrections).trainingDays?.weekdays.length ?? 0
  if (own > 0) return { daysPerWeek: own, basis: 'own' }
  const trained = new Set(
    input.sets
      .filter((set) => set.deletedAt === null && set.completedAt !== null && set.kind !== 'warmup')
      .map(({ workoutId }) => workoutId),
  )
  const workoutDates = input.workouts
    .filter(
      ({ id, endedAt, deletedAt }) => deletedAt === null && endedAt !== null && trained.has(id),
    )
    .map(({ localDate }) => localDate)
  const fact = trainingDays({ today: input.today, workoutDates })
  if (fact.status !== 'known') return null
  const { from, to } = fact.basis
  const dates = [...new Set(workoutDates)].filter((date) => date >= from && date <= to)
  const weeks = Map.groupBy(dates, (date) => weekDates(date)[0])
  if (weeks.size === 0) return null
  return {
    daysPerWeek: Math.round(median([...weeks.values()].map((week) => week.length))),
    basis: 'log',
  }
}

export interface ShortMuscle {
  muscle: TrainedMuscle
  weeklySets: number
  // The sets to add to the plan's exercises of the muscle; empty when the plan
  // has none, or none with room.
  changes: PlanSetSuggestion[]
}

export interface PlanFit {
  frequency: TrainingFrequency
  weeklySets: Record<TrainedMuscle, number>
  short: ShortMuscle[]
}

/**
 * Whether a plan trains each muscle enough (M9-14, "Does the plan fit" in
 * docs/design/progress.md): its sets a week at the user's training frequency, and
 * the groups under the effective band, the limit of the low-volume card on
 * Today. A group counts as short when the plan trains it as a primary muscle,
 * or when it is one of the main groups. `planDays` and `planItems` are the
 * plan's own. Null while the plan has a day without an exercise: it is
 * still being put together.
 *
 * Without a known frequency the plan is taken as trained once a week, but at
 * least `assumedDaysPerWeek` days: a plan of one or two days is made to repeat.
 */
export function planFit(input: {
  planDays: readonly PlanDay[]
  planItems: readonly PlanItem[]
  // The user's own exercises.
  custom: readonly Exercise[]
  frequency: TrainingFrequency | null
}): PlanFit | null {
  const { effective } = domainConfig.muscleVolume.zones
  const { assumedDaysPerWeek } = domainConfig.planFit
  const mainGroups: readonly TrainedMuscle[] = domainConfig.planFit.mainGroups
  const muscles = exerciseMuscles(input.custom)
  const days = input.planDays
    .filter(({ deletedAt }) => deletedAt === null)
    .toSorted((a, b) => a.position - b.position)
  const items = days.flatMap((day) =>
    input.planItems
      .filter((item) => item.planDayId === day.id && item.deletedAt === null)
      .toSorted((a, b) => a.position - b.position)
      .map((item) => ({ item, day })),
  )
  const filled = new Set(items.map(({ day }) => day.id))
  if (days.length === 0 || filled.size < days.length) return null
  const frequency = input.frequency ?? {
    daysPerWeek: Math.max(days.length, assumedDaysPerWeek),
    basis: 'assumed',
  }
  const { daysPerWeek } = frequency
  const planned = items.map(({ item }) => item)
  const weeklySets = plannedWeeklySets(planned, muscles, { days: days.length, daysPerWeek })
  const roundSets = plannedWeeklySets(planned, muscles, { days: 1, daysPerWeek: 1 })
  // The sets one round of the plan needs to reach the effective band.
  const roundNeeds = (effective * days.length) / daysPerWeek

  const customById = new Map(input.custom.map((exercise) => [exercise.id, exercise]))
  const short = TRAINED_MUSCLES.flatMap((muscle): ShortMuscle[] => {
    const direct = items.filter(({ item }) => muscles.get(item.exerciseId)?.muscle === muscle)
    if (weeklySets[muscle] >= effective) return []
    if (direct.length === 0 && !mainGroups.includes(muscle)) return []
    const room = direct.filter(
      ({ item, day }) =>
        exerciseLogType(customById.get(item.exerciseId) ?? {}) !== 'cardio' &&
        supersetMembers(
          items.filter((other) => other.day.id === day.id).map((other) => other.item),
          item.id,
        ).length === 1,
    )
    const missing = Math.ceil(roundNeeds - roundSets[muscle])
    return [{ muscle, weeklySets: weeklySets[muscle], changes: raise(room, missing) }]
  })
  return { frequency, weeklySets, short }
}

// `missing` sets a round, spread over the exercises that have room, within the
// limits of "Advice into the plan".
function raise(
  room: readonly { item: PlanItem; day: PlanDay }[],
  missing: number,
): PlanSetSuggestion[] {
  const { perExercise, exercises, maxSets } = domainConfig.planSets
  const changes: PlanSetSuggestion[] = []
  let left = missing
  for (const { item, day } of room) {
    const add = Math.min(left, perExercise, maxSets - item.targetSets)
    if (add <= 0 || changes.length === exercises) continue
    changes.push({
      itemId: item.id,
      dayName: day.name,
      exerciseId: item.exerciseId,
      fromSets: item.targetSets,
      toSets: item.targetSets + add,
    })
    left -= add
  }
  return changes
}

/** The plan trains the muscle enough; the workouts done lately did not. */
export interface PlanEnough {
  kind: 'enough'
  weeklySets: number
  daysPerWeek: number
}

/**
 * What the low-volume card says about the current plan. It asks for more sets
 * only when the plan itself is short of them (`fit`, of the current plan): a
 * plan that has enough needs its workouts done, not more sets, so the card and
 * the plan's page never disagree.
 */
export function lowMusclePlan({
  low,
  fit,
  today,
  ...data
}: {
  low: LowMuscle
  fit: PlanFit | null
  today: LocalDate
} & Omit<
  Parameters<typeof planSetAdvice>[0],
  'muscle' | 'exerciseId' | 'addSets' | 'from' | 'to'
>): PlanSetAdvice | PlanEnough | null {
  const { days, zones } = domainConfig.muscleVolume
  const advice = planSetAdvice({
    ...data,
    muscle: low.muscle,
    exerciseId: low.exerciseId,
    // From the better week: a missed workout is no reason to plan more.
    addSets: Math.ceil(zones.effective - Math.max(...low.weeklySets)),
    from: addDays(today, 1 - days * low.weeklySets.length),
    to: today,
  })
  if (advice?.kind !== 'add' || fit === null) return advice
  if (fit.short.some(({ muscle }) => muscle === low.muscle)) return advice
  return {
    kind: 'enough',
    weeklySets: fit.weeklySets[low.muscle],
    daysPerWeek: fit.frequency.daysPerWeek,
  }
}
