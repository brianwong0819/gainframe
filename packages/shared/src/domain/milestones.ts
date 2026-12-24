import { domainConfig } from '../config.ts'
import type { Phase } from '../schemas/profile.ts'
import type { LocalDate } from '../schemas/row.ts'
import { type Journey, journeyWeeks } from './journey.ts'
import type { WorkoutSummaryEntry } from './workout-summary.ts'

const config = domainConfig.milestones
const WORKOUT_STEPS: readonly number[] = config.workouts
const STREAK_STEPS: readonly number[] = config.streakWeeks

export type MilestoneGoal =
  | { kind: 'workouts'; count: number }
  | { kind: 'streak'; weeks: number }
  // The seven-day average this many kg above day one's.
  | { kind: 'weightGain'; kg: number }
  // An estimated 1RM of this many kg.
  | { kind: 'lift'; exerciseId: string; kg: number }

export type Milestone = (MilestoneGoal | { kind: 'firstWorkout' }) & {
  localDate: LocalDate
  // The workout that reached it; null for a weight milestone.
  workoutId: string | null
}

export interface NextMilestone {
  goal: MilestoneGoal
  // In the goal's unit: workouts, weeks or kg.
  remaining: number
  // From the previous step of the same kind to this one, 0 to 1.
  progress: number
}

export interface Milestones {
  // Newest first.
  reached: Milestone[]
  // The goal with the most progress; null when none is left.
  next: NextMilestone | null
}

// The step of `steps` after `value` and the one before it (0 before the first).
function around(value: number, steps: readonly number[]) {
  const index = steps.findIndex((step) => step > value)
  if (index === -1) return null
  return { next: steps[index] ?? 0, previous: steps[index - 1] ?? 0 }
}

function nextOf(goal: MilestoneGoal, value: number, previous: number, next: number) {
  return { goal, remaining: next - value, progress: (value - previous) / (next - previous) }
}

const gaining = (phase: Phase | null) => phase === null || phase === 'bulk'

/**
 * The milestones of "Since day one" ("Since day one" in
 * docs/design/journey.md), reached and next: the first workout, workout
 * counts, streak lengths, each `weightGainStepKg` gained while gaining, and
 * each `liftStepKg` of an estimated 1RM above the lift's first one. The
 * weight milestones read the seven-day average, so one heavy weigh-in does
 * not reach one. `journey` is `journey()` of the same `entries`.
 */
export function milestones(input: {
  journey: Journey
  entries: readonly WorkoutSummaryEntry[]
  phase: Phase | null
  today: LocalDate
}): Milestones {
  const { journey } = input
  const reached: Milestone[] = []
  const candidates: NextMilestone[] = []

  const weeks = journeyWeeks(input.entries, journey.dayOne, input.today)
  const sorted = weeks.flatMap(({ workouts }) => workouts)
  sorted.forEach(({ workout }, index) => {
    const count = index + 1
    const at = { localDate: workout.localDate, workoutId: workout.id }
    if (count === 1) reached.push({ kind: 'firstWorkout', ...at })
    if (WORKOUT_STEPS.includes(count)) reached.push({ kind: 'workouts', count, ...at })
  })
  const workoutStep = around(sorted.length, WORKOUT_STEPS)
  if (workoutStep !== null) {
    const { previous, next } = workoutStep
    candidates.push(nextOf({ kind: 'workouts', count: next }, sorted.length, previous, next))
  }

  let run = 0
  for (const { workouts } of weeks) {
    const completing = workouts[domainConfig.journey.streakWorkouts - 1]
    if (completing === undefined) {
      run = 0
      continue
    }
    run += 1
    if (STREAK_STEPS.includes(run)) {
      const { localDate, id } = completing.workout
      reached.push({ kind: 'streak', weeks: run, localDate, workoutId: id })
    }
  }
  const streakStep = around(journey.streakWeeks, STREAK_STEPS)
  if (streakStep !== null) {
    const { previous, next } = streakStep
    candidates.push(nextOf({ kind: 'streak', weeks: next }, journey.streakWeeks, previous, next))
  }

  const { weight } = journey
  if (weight !== null && gaining(input.phase)) {
    const step = config.weightGainStepKg
    let reachedKg = 0
    for (const point of weight.trend) {
      const steps = Math.floor((point.averageKg - weight.firstKg) / step)
      for (let kg = reachedKg + step; kg <= steps * step; kg += step) {
        reached.push({ kind: 'weightGain', kg, localDate: point.localDate, workoutId: null })
      }
      reachedKg = Math.max(reachedKg, steps * step)
    }
    const gain = Math.max(0, weight.latest.averageKg - weight.firstKg)
    const next = (Math.floor(gain / step) + 1) * step
    candidates.push(nextOf({ kind: 'weightGain', kg: next }, gain, next - step, next))
  }

  const step = config.liftStepKg
  for (const lift of journey.lifts) {
    if (lift.measure !== 'e1rm') continue
    const { exerciseId } = lift
    let top = lift.first.value
    for (const point of lift.points.slice(1)) {
      for (let kg = (Math.floor(top / step) + 1) * step; kg <= point.value; kg += step) {
        const at = { localDate: point.localDate, workoutId: point.workoutId }
        reached.push({ kind: 'lift', exerciseId, kg, ...at })
      }
      top = Math.max(top, point.value)
    }
    const next = (Math.floor(top / step) + 1) * step
    candidates.push(nextOf({ kind: 'lift', exerciseId, kg: next }, top, next - step, next))
  }

  return {
    reached: reached.toSorted((a, b) => b.localDate.localeCompare(a.localDate)),
    next: candidates.reduce<NextMilestone | null>(
      (best, each) => (best === null || each.progress > best.progress ? each : best),
      null,
    ),
  }
}
