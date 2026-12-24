import { domainConfig } from '../config.ts'
import type { BuiltInExercise } from '../schemas/exercise.ts'
import type { LocalDate } from '../schemas/row.ts'
import type { Workout, WorkoutExercise, WorkoutSet, WeightUnit } from '../schemas/workout.ts'
import { daysBetween } from './body-weight.ts'
import { afterLighterWeeks, type LighterDays } from './lighter-week.ts'
import { addDays } from './nutrition.ts'
import {
  type ExerciseMuscles,
  muscleVolume,
  muscleZone,
  type MuscleVolume,
  type TrainedMuscle,
} from './muscle-volume.ts'
import type { RepRange } from './progression.ts'
import { latestBreak } from './training-break.ts'
import { type CustomWeightSteps, weightStepFor } from './weight-step.ts'
import { fromKg, toKg } from './weight-unit.ts'
import type { StrengthPoint } from './workout-summary.ts'

export interface Plateau {
  // The first workout to reach the highest estimated 1RM.
  best: StrengthPoint
  // The day the flat span starts: the best workout's, or, after a break since
  // then, the day the lost strength should be back, or the day after a lighter
  // week.
  flatSince: LocalDate
  // Whole days from `flatSince` to today.
  days: number
  // Workouts after the best, none of them higher.
  workoutsSince: number
}

/**
 * Whether an exercise's strength has been flat ("Plateau verdict" in
 * docs/design/progress.md). `points` are its `strengthHistory` by `e1rm`, or by
 * `reps` for a bodyweight exercise, oldest first. Equalling the best is not a new best. Null when the lift is still
 * rising, has too few workouts since its best, or was not trained lately.
 * A break makes the lift weaker without being a plateau (M9-07), so after one
 * the days and the workouts count only once the strength had time to return.
 * A lighter week (M9-10) is the answer to a plateau, so the count starts again
 * after it, and the verdict is quiet while it lasts.
 * `trainedDays` are all the days the exercise was trained, the latest first.
 */
export function plateauOf(
  points: readonly StrengthPoint[],
  today: LocalDate,
  trainedDays: readonly LocalDate[],
  lighterWeeks: readonly LighterDays[],
): Plateau | null {
  const { flatDays, minWorkouts, activeDays } = domainConfig.plateau
  const latest = points.at(-1)
  if (latest === undefined || daysBetween(latest.localDate, today) > activeDays) return null
  const bestIndex = points.reduce(
    (best, point, index) => (point.value > (points[best]?.value ?? -Infinity) ? index : best),
    0,
  )
  const best = points[bestIndex]
  if (best === undefined) return null
  const starts = [
    best.localDate,
    regainedOn(best.localDate, trainedDays),
    afterLighterWeeks(lighterWeeks),
  ].filter((day) => day !== null)
  const flatSince = starts.reduce((latest, day) => (day > latest ? day : latest))
  const days = daysBetween(flatSince, today)
  const flatWorkouts = points
    .slice(bestIndex + 1)
    .filter(({ localDate }) => localDate >= flatSince).length
  if (days < flatDays || flatWorkouts < minWorkouts) return null
  return { best, flatSince, days, workoutsSince: points.length - 1 - bestIndex }
}

// The day the strength lost in the latest break after `best` should be back;
// null without one. `trainedDays` are the lift's days, the latest first.
function regainedOn(best: LocalDate, trainedDays: readonly LocalDate[]): LocalDate | null {
  const found = latestBreak(trainedDays)
  const back = found === null ? undefined : trainedDays[found.back]
  if (found === null || back === undefined || back <= best) return null
  return addDays(back, Math.ceil(found.days * domainConfig.trainingBreak.regainShare))
}

// The days with a completed set of the exercise, the latest first. Not taken
// from its strength points: a workout of only high-rep sets has none.
function trainedDaysOf(exerciseId: string, log: TrainingLog): LocalDate[] {
  const ids = new Set(
    log.sets
      .filter(
        (set) =>
          set.exerciseId === exerciseId && set.deletedAt === null && set.completedAt !== null,
      )
      .map((set) => set.workoutId),
  )
  const days = log.workouts
    .filter((workout) => workout.deletedAt === null && ids.has(workout.id))
    .map((workout) => workout.localDate)
  return [...new Set(days)].toSorted((a, b) => b.localeCompare(a))
}

/**
 * Whether any counted set of the exercise from `from` on carried added load.
 * A bodyweight exercise is judged by its most reps only while it has none:
 * reps that fall after load is added are progress, not a plateau.
 */
export function hasAddedLoad(input: {
  exerciseId: string
  workouts: readonly Pick<Workout, 'id' | 'localDate' | 'deletedAt'>[]
  sets: readonly WorkoutSet[]
  from: LocalDate
}): boolean {
  const inSpan = new Set(
    input.workouts
      .filter((w) => w.deletedAt === null && w.localDate >= input.from)
      .map((w) => w.id),
  )
  return input.sets.some(
    (set) =>
      set.exerciseId === input.exerciseId &&
      set.deletedAt === null &&
      set.completedAt !== null &&
      (set.kind === 'working' || set.kind === 'failure') &&
      set.weightKg > 0 &&
      inSpan.has(set.workoutId),
  )
}

// One workout's sets of the exercise: the plan's rep range its slot copied (null
// for an exercise added by hand) and its completed sets.
export interface SlotPerformance {
  range: RepRange | null
  sets: readonly WorkoutSet[]
}

/**
 * The exercise in its latest `count` workouts, the latest first, each with its
 * completed sets in order. A workout with two slots of the exercise (one added
 * twice, or a superset split by a swap, M9-08) counts once, with the later
 * slot's range. Deleted rows, slots with no completed set and workouts given up
 * after the exercise's warm-up are skipped.
 */
export function latestSlots(input: {
  exerciseId: string
  workouts: readonly Pick<Workout, 'id' | 'startedAt' | 'deletedAt'>[]
  slots: readonly WorkoutExercise[]
  sets: readonly WorkoutSet[]
  count: number
}): SlotPerformance[] {
  const started = new Map(
    input.workouts.filter((w) => w.deletedAt === null).map((w) => [w.id, Date.parse(w.startedAt)]),
  )
  const setsBySlot = new Map<string, WorkoutSet[]>()
  for (const set of input.sets) {
    if (set.exerciseId !== input.exerciseId || set.deletedAt !== null) continue
    if (set.completedAt === null) continue
    const list = setsBySlot.get(set.workoutExerciseId) ?? []
    list.push(set)
    setsBySlot.set(set.workoutExerciseId, list)
  }
  const byWorkout = new Map<string, WorkoutExercise[]>()
  for (const slot of input.slots.toSorted((a, b) => a.position - b.position)) {
    if (slot.exerciseId !== input.exerciseId || slot.deletedAt !== null) continue
    if (!started.has(slot.workoutId) || !setsBySlot.has(slot.id)) continue
    byWorkout.set(slot.workoutId, [...(byWorkout.get(slot.workoutId) ?? []), slot])
  }
  return [...byWorkout]
    .toSorted(([a], [b]) => (started.get(b) ?? 0) - (started.get(a) ?? 0))
    .map(([, slots]) => {
      const { repsMin = null, repsMax = null } = slots.at(-1) ?? {}
      return {
        range: repsMin === null || repsMax === null ? null : { repsMin, repsMax },
        sets: slots.flatMap((slot) =>
          (setsBySlot.get(slot.id) ?? []).toSorted((a, b) => a.position - b.position),
        ),
      }
    })
    .filter(({ sets }) => sets.some(({ kind }) => kind !== 'warmup'))
    .slice(0, input.count)
}

// The one suggestion a plateau gets. `weeklySets` is the primary muscle's
// average over the plateau's span, null for a full-body exercise. moreSets:
// under the target zone. lighterWeek: over it (`high`), or inside it without
// the reps stuck (`enough`); `sets` is the share of sets to keep. dropLoad:
// inside the zone with every working set of the latest workouts at the bottom
// of the plan's range; weights in kg. harder: a bodyweight exercise inside
// the zone (or full-body), which progresses by added load or a harder variant
// rather than by a lighter weight.
export type PlateauAdvice =
  | { kind: 'moreSets'; muscle: TrainedMuscle; weeklySets: number; addSets: number }
  | {
      kind: 'lighterWeek'
      reason: 'high' | 'enough'
      muscle: TrainedMuscle | null
      weeklySets: number | null
      share: number
    }
  | { kind: 'dropLoad'; repsMin: number; workouts: number; fromKg: number; toKg: number }
  | { kind: 'harder'; muscle: TrainedMuscle | null; weeklySets: number | null }

const isWorking = (set: WorkoutSet) => set.kind === 'working' || set.kind === 'failure'

// The heaviest working weight of the latest slot, in kg, when each of the
// latest `stuckWorkouts` slots had a plan range and every working set stopped
// at or below its bottom; else null.
function stuckWeightKg(slots: readonly SlotPerformance[]): number | null {
  const { stuckWorkouts } = domainConfig.plateau
  const recent = slots.slice(0, stuckWorkouts)
  if (recent.length < stuckWorkouts) return null
  const stuck = recent.every(({ range, sets }) => {
    const working = sets.filter(isWorking)
    return range !== null && working.length > 0 && working.every((set) => set.reps <= range.repsMin)
  })
  if (!stuck) return null
  const latest = recent[0]?.sets.filter(isWorking) ?? []
  const heaviest = Math.max(...latest.map((set) => set.weightKg))
  return heaviest > 0 ? heaviest : null
}

/**
 * The days a plateau spans: from the day after `flatSince` to today,
 * `plateau.days` days in all. The suggestion reads the sets of this span, so
 * it describes the training that stopped paying off.
 */
export function plateauSpan(
  plateau: Plateau,
  today: LocalDate,
): { from: LocalDate; to: LocalDate } {
  return { from: addDays(plateau.flatSince, 1), to: today }
}

/**
 * The suggestion for a plateaued exercise. `volume` is `muscleVolume` over
 * `plateauSpan`, which is `days` long; `slots` come from `latestSlots`, the
 * latest first; `step` is the user's weight step in `unit`, which the lighter
 * weight is rounded down to.
 */
export function plateauAdvice(input: {
  muscle: TrainedMuscle | null
  volume: Record<TrainedMuscle, MuscleVolume>
  days: number
  // Judged by its most reps: no lighter weight to drop to.
  bodyweight: boolean
  slots: readonly SlotPerformance[]
  step: number
  unit: WeightUnit
}): PlateauAdvice {
  const { addSets, dropShare } = domainConfig.plateau
  const { muscle } = input
  const weeklySets = muscle === null ? null : input.volume[muscle].sets / (input.days / 7)
  const zone = weeklySets === null ? null : muscleZone(weeklySets, true)
  const lighter = (reason: 'high' | 'enough'): PlateauAdvice => ({
    kind: 'lighterWeek',
    reason,
    muscle,
    weeklySets,
    share: domainConfig.lighterWeek.share,
  })
  if (zone === 'high') return lighter('high')
  if (muscle !== null && weeklySets !== null && zone !== 'target') {
    return { kind: 'moreSets', muscle, weeklySets, addSets }
  }
  if (input.bodyweight) return { kind: 'harder', muscle, weeklySets }
  const fromWeightKg = stuckWeightKg(input.slots)
  const repsMin = input.slots[0]?.range?.repsMin
  if (fromWeightKg !== null && repsMin !== undefined) {
    const shown = fromKg(fromWeightKg * (1 - dropShare), input.unit)
    const lower = toKg(Math.floor(shown / input.step + 1e-6) * input.step, input.unit)
    if (lower > 0 && lower < fromWeightKg) {
      return {
        kind: 'dropLoad',
        repsMin,
        workouts: domainConfig.plateau.stuckWorkouts,
        fromKg: fromWeightKg,
        toKg: lower,
      }
    }
  }
  return lighter('enough')
}

// The training log a plateau is judged from: live workouts, completed sets,
// exercise slots (for the rep range each workout followed), each exercise's
// muscles, its weight unit where not kg, the user's weight steps and the
// lighter weeks.
export interface TrainingLog {
  workouts: readonly Workout[]
  sets: readonly WorkoutSet[]
  slots: readonly WorkoutExercise[]
  muscles: ExerciseMuscles
  units: ReadonlyMap<string, WeightUnit>
  steps: CustomWeightSteps
  lighterWeeks: readonly LighterDays[]
}

export interface PlateauVerdict {
  plateau: Plateau
  advice: PlateauAdvice
  unit: WeightUnit
  bodyweight: boolean
  // Sets per muscle group over the plateau's span.
  volume: Record<TrainedMuscle, MuscleVolume>
}

/**
 * The plateau and its suggestion for an exercise whose strength history is
 * `points`: by estimated 1RM, or by most reps for a bodyweight exercise; null
 * when it is not flat. The suggestion reads the sets per muscle group over
 * the plateau's span ("Plateau verdict" in docs/design/progress.md). A
 * bodyweight exercise that carried added load since its best is not judged.
 * The device's exercise page and the server's plateau analysis (M5-05) both
 * call it, so they agree on which lifts are stuck.
 */
export function plateauVerdict(input: {
  log: TrainingLog
  exercise: Pick<BuiltInExercise, 'id' | 'muscle' | 'equipment'>
  points: readonly StrengthPoint[]
  today: LocalDate
}): PlateauVerdict | null {
  const { log, exercise } = input
  const bodyweight = exercise.equipment === 'bodyweight'
  const plateau = plateauOf(
    input.points,
    input.today,
    trainedDaysOf(exercise.id, log),
    log.lighterWeeks,
  )
  if (plateau === null) return null
  if (
    bodyweight &&
    hasAddedLoad({
      exerciseId: exercise.id,
      workouts: log.workouts,
      sets: log.sets,
      from: plateau.best.localDate,
    })
  ) {
    return null
  }
  const unit = log.units.get(exercise.id) ?? 'kg'
  const slots = latestSlots({
    exerciseId: exercise.id,
    workouts: log.workouts,
    slots: log.slots,
    sets: log.sets,
    count: domainConfig.plateau.stuckWorkouts,
  })
  const span = plateauSpan(plateau, input.today)
  const volume = muscleVolume({
    workouts: log.workouts,
    sets: log.sets,
    muscles: log.muscles,
    ...span,
  })
  const advice = plateauAdvice({
    muscle: exercise.muscle === 'full_body' ? null : exercise.muscle,
    volume,
    days: plateau.days,
    bodyweight,
    slots,
    step: weightStepFor(exercise.equipment, unit, log.steps),
    unit,
  })
  return { plateau, advice, unit, bodyweight, volume }
}
