import { domainConfig } from '../config.ts'
import type { LocalDate } from '../schemas/row.ts'
import type { WeightUnit, WorkoutSet } from '../schemas/workout.ts'
import { daysBetween } from './body-weight.ts'
import { defaultRepRange, type EaseBack, type RepRange, workingSets } from './progression.ts'
import { fromKg, stepToGrid, toKg } from './weight-unit.ts'

// One earlier workout of an exercise: its day and the completed sets.
export interface DatedPerformance {
  localDate: LocalDate
  sets: readonly WorkoutSet[]
}

// How far a gap of `days` days sets an exercise back: its place in
// `domainConfig.trainingBreak.levels`, -1 when it is too short to be a break.
function breakLevel(days: number): number {
  return domainConfig.trainingBreak.levels.findLastIndex((level) => days >= level.days)
}

export interface TrainingBreak {
  // Whole days between the two workouts around it.
  days: number
  // The index in the list of the day training started again.
  back: number
}

/**
 * The latest break in the days an exercise was trained, the latest day first;
 * null without one. An exercise whose two gaps before that were as long is
 * simply trained that rarely, which is not a break.
 */
export function latestBreak(days: readonly LocalDate[]): TrainingBreak | null {
  const gaps = days.slice(0, -1).map((day, index) => daysBetween(days[index + 1] ?? day, day))
  const back = gaps.findIndex((gap) => breakLevel(gap) >= 0)
  const gap = gaps[back]
  if (gap === undefined) return null
  const earlier = gaps.slice(back + 1, back + 3)
  const rare =
    earlier.length === 2 && earlier.every((other) => breakLevel(other) >= breakLevel(gap))
  return rare ? null : { days: gap, back }
}

/**
 * The workouts the progression rule may read: those since the latest break,
 * so that what was lifted before it does not confirm a weight again.
 */
export function performancesSinceBreak(
  performances: readonly DatedPerformance[],
  today: LocalDate,
): readonly DatedPerformance[] {
  const found = latestBreak([today, ...performances.map(({ localDate }) => localDate)])
  return found === null ? performances : performances.slice(0, found.back)
}

/**
 * Whether the latest break of one of an exercise's slots was none for the
 * exercise: a light slot skipped for weeks while the heavy one was done loses no
 * strength. Both lists hold the days trained, today first.
 */
export function trainedThroughBreak(
  slotDays: readonly LocalDate[],
  exerciseDays: readonly LocalDate[],
): boolean {
  const found = latestBreak(slotDays)
  if (found === null) return false
  const back = slotDays[found.back]
  const last = slotDays[found.back + 1]
  if (back === undefined || last === undefined) return false
  const between = exerciseDays.filter((day) => day >= last && day <= back)
  return between
    .slice(0, -1)
    .every((day, index) => breakLevel(daysBetween(between[index + 1] ?? day, day)) < 0)
}

/**
 * The lighter start after a break from an exercise, and the way back up.
 * `performances` are its earlier workouts, the latest first, as many as
 * `easeBackHistory` asks for.
 *
 * The first workout back takes the sets of the last one before the break (or
 * of the one before that, when a break came before it too and it was heavier)
 * with their weight cut by the break's share, or their reps for a bodyweight
 * exercise. Each later one climbs by an equal part from what was really
 * lifted until the old weight is reached, so a user who ignores the lighter
 * start is never sent back down. After a set short of the reps the climb
 * waits for that workout.
 *
 * Null when there is no break and when the return is over: the old weight was
 * reached, or twice the planned number of workouts passed without reaching it.
 */
export function easeBack(input: {
  performances: readonly DatedPerformance[]
  today: LocalDate
  range: RepRange | null
  bodyweight: boolean
  step: number
  unit: WeightUnit
}): EaseBack | null {
  const { performances, bodyweight, unit } = input
  const days = [input.today, ...performances.map(({ localDate }) => localDate)]
  const found = latestBreak(days)
  const level = domainConfig.trainingBreak.levels[breakLevel(found?.days ?? 0)]
  if (found === null || level === undefined || found.back > 2 * level.steps) return null

  // Reps for a bodyweight exercise, else the weight as shown in `unit`.
  const step = bodyweight ? 1 : input.step
  const amount = (set: WorkoutSet) => (bodyweight ? set.reps : fromKg(set.weightKg, unit))
  const top = (sets: readonly WorkoutSet[]) => Math.max(0, ...workingSets(sets).map(amount))

  // Two breaks in a row: the light workout between them is not what to climb
  // back to.
  const last = performances[found.back]
  const older =
    latestBreak(days.slice(found.back + 1))?.back === 0 ? performances[found.back + 1] : undefined
  if (last === undefined || workingSets(last.sets).length === 0) return null
  const before = older !== undefined && top(older.sets) > top(last.sets) ? older : last
  const reference = workingSets(before.sets)
  const target = top(before.sets)

  // The nearest step, but at least one: a cut never empties the bar.
  const onGrid = (value: number) => Math.max(step, Math.round(value / step) * step)
  let start: number
  if (found.back === 0) {
    start = Math.min(top(last.sets), onGrid(target * (1 - level.share)))
  } else {
    const latest = workingSets(performances[0]?.sets ?? [])
    const lifted = top(latest)
    if (latest.length === 0 || lifted >= target) return null
    if (bodyweight) {
      // Reps at another added load do not compare.
      const load = (sets: readonly WorkoutSet[]) => Math.max(...sets.map((set) => set.weightKg))
      if (load(latest) !== load(reference)) return null
    } else {
      const { repsMin } = input.range ?? defaultRepRange()
      const enough = Math.min(repsMin, ...reference.map((set) => set.reps))
      if (latest.some((set) => set.reps < enough)) return null
    }
    const climbed = onGrid(lifted + (target * level.share) / level.steps)
    start = Math.min(target, Math.max(climbed, stepToGrid(lifted, step, 1)))
  }

  // Drop sets shrink with the working sets; a warm-up only has to stay at or
  // below them.
  const scaled = (set: WorkoutSet): WorkoutSet => {
    if (start === target || (bodyweight && set.kind === 'warmup')) return set
    const value =
      set.kind === 'warmup'
        ? Math.min(amount(set), start)
        : Math.min(amount(set), onGrid((amount(set) * start) / target))
    if (value === amount(set)) return set
    return bodyweight ? { ...set, reps: value } : { ...set, weightKg: toKg(value, unit) }
  }
  const sets = before.sets.map(scaled)
  const stored = (rows: readonly WorkoutSet[]) =>
    Math.max(...workingSets(rows).map((set) => (bodyweight ? set.reps : set.weightKg)))
  return {
    kind: 'easeBack',
    days: found.days,
    workout: found.back + 1,
    measure: bodyweight ? 'reps' : 'weight',
    start: stored(sets),
    target: stored(before.sets),
    sets,
  }
}

// How many earlier workouts `easeBack` reads: the longest return, the workout
// before the break, and the two before that for how rarely it is trained.
export function easeBackHistory(): number {
  return 2 * Math.max(...domainConfig.trainingBreak.levels.map(({ steps }) => steps)) + 3
}
