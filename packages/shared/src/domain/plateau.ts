import { domainConfig } from '../config.ts'
import type { LocalDate } from '../schemas/row.ts'
import type { Workout, WorkoutExercise, WorkoutSet, WeightUnit } from '../schemas/workout.ts'
import { daysBetween } from './body-weight.ts'
import { addDays } from './nutrition.ts'
import { muscleZone, type MuscleVolume, type TrainedMuscle } from './muscle-volume.ts'
import type { RepRange } from './progression.ts'
import { fromKg, toKg } from './weight-unit.ts'
import type { StrengthPoint } from './workout-summary.ts'

export interface Plateau {
  // The first workout to reach the highest estimated 1RM.
  best: StrengthPoint
  // Whole days from that workout to today.
  days: number
  // Workouts after it, none of them higher.
  workoutsSince: number
}

/**
 * Whether an exercise's strength has been flat ("Plateau verdict" in
 * docs/design-system.md). `points` are its `strengthHistory` by `e1rm`, or by
 * `reps` for a bodyweight exercise, oldest first. Equalling the best is not a new best. Null when the lift is still
 * rising, has too few workouts since its best, or was not trained lately.
 */
export function plateauOf(points: readonly StrengthPoint[], today: LocalDate): Plateau | null {
  const { flatDays, minWorkouts, activeDays } = domainConfig.plateau
  const latest = points.at(-1)
  if (latest === undefined || daysBetween(latest.localDate, today) > activeDays) return null
  const bestIndex = points.reduce(
    (best, point, index) => (point.value > (points[best]?.value ?? -Infinity) ? index : best),
    0,
  )
  const best = points[bestIndex]
  if (best === undefined) return null
  const days = daysBetween(best.localDate, today)
  const workoutsSince = points.length - 1 - bestIndex
  if (days < flatDays || workoutsSince < minWorkouts) return null
  return { best, days, workoutsSince }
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

// One workout's slot of the exercise: the plan's rep range it copied (null for
// an exercise added by hand) and its completed sets.
export interface SlotPerformance {
  range: RepRange | null
  sets: readonly WorkoutSet[]
}

/**
 * The exercise's slots in its latest `count` workouts, the latest first, each
 * with its completed sets in order. Deleted rows and slots with no completed
 * set are skipped.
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
  return input.slots
    .filter(
      (slot) =>
        slot.exerciseId === input.exerciseId &&
        slot.deletedAt === null &&
        started.has(slot.workoutId) &&
        setsBySlot.has(slot.id),
    )
    .toSorted(
      (a, b) =>
        (started.get(b.workoutId) ?? 0) - (started.get(a.workoutId) ?? 0) ||
        b.position - a.position,
    )
    .slice(0, input.count)
    .map((slot) => ({
      range:
        slot.repsMin === null || slot.repsMax === null
          ? null
          : { repsMin: slot.repsMin, repsMax: slot.repsMax },
      sets: (setsBySlot.get(slot.id) ?? []).toSorted((a, b) => a.position - b.position),
    }))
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
 * The days a plateau spans: from the day after its best workout to today,
 * `plateau.days` days in all. The suggestion reads the sets of this span, so
 * it describes the training that stopped paying off.
 */
export function plateauSpan(
  plateau: Plateau,
  today: LocalDate,
): { from: LocalDate; to: LocalDate } {
  return { from: addDays(plateau.best.localDate, 1), to: today }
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
  const { addSets, lighterWeekShare, dropShare } = domainConfig.plateau
  const { muscle } = input
  const weeklySets = muscle === null ? null : input.volume[muscle].sets / (input.days / 7)
  const zone = weeklySets === null ? null : muscleZone(weeklySets, true)
  const lighter = (reason: 'high' | 'enough'): PlateauAdvice => ({
    kind: 'lighterWeek',
    reason,
    muscle,
    weeklySets,
    share: lighterWeekShare,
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
