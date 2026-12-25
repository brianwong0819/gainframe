import { domainConfig } from '../config.ts'
import type { LocalDate } from '../schemas/row.ts'
import { slopeKgPerDay } from './energy-calibration.ts'
import type { JourneyLift } from './journey.ts'
import { localHour, toLocalDate } from './local-date.ts'
import { median } from './median.ts'
import { addDays } from './nutrition.ts'
import { type PlanRest, type PlanRestChange, shiftedRests } from './plan-rest.ts'
import { restSeconds } from './rest.ts'
import { weekDates } from './week.ts'
import { hasClock, type WorkoutSummaryEntry } from './workout-summary.ts'

const config = domainConfig.learnedFacts
const DAYS_PER_MONTH = 30.44

// Where a fact is, or could be, put to use, so the page can say why it matters.
export type FactUse =
  | 'nudgeHour'
  | 'proteinNudge'
  | 'restTimer'
  | 'plateau'
  | 'energyTarget'
  | 'mealPrefill'
  | 'weightVerdict'

// What a fact still needs before the rules can tell: `have` of `need`.
export interface FactNeeds {
  unit:
    | 'workouts'
    | 'weeks'
    | 'rests'
    | 'lifts'
    | 'foodDays'
    | 'fullDays'
    | 'weighIns'
    | 'days'
    | 'measureDays'
    | 'measureWeeks'
  have: number
  need: number
}

// What a known fact rests on: `count` of `unit` from `from` to `to`.
export interface FactBasis {
  unit: 'workouts' | 'weeks' | 'rests' | 'foodDays' | 'fullDays' | 'measureDays'
  count: number
  from: LocalDate
  to: LocalDate
  // With `fullDays`: the logged days left out because only part of the day
  // was logged (`fullDays` in full-days.ts).
  partialDays?: number
}

export type LearnedFact<Value, Action = never> =
  | { status: 'learning'; uses: readonly FactUse[]; needs: FactNeeds }
  | {
      status: 'known'
      uses: readonly FactUse[]
      basis: FactBasis
      value: Value
      // A change the fact suggests, which the page offers as one tap; null
      // when the user's habit and the app's setting already agree.
      action: Action | null
    }

export const learning = (uses: readonly FactUse[], needs: FactNeeds) =>
  ({ status: 'learning', uses, needs }) as const

// Monday 1 to Sunday 7.
export const weekday = (date: LocalDate) => weekDates(date).indexOf(date) + 1

/**
 * The weekdays the user usually trains on (1 is Monday): those trained in at
 * least `dayShare` of the last `dayWeeks` full weeks. The current week is
 * left out, since it is not over; the weeks before the first workout's week
 * do not count. An empty list means no weekday is regular yet.
 */
export function trainingDays(input: {
  today: LocalDate
  workoutDates: readonly LocalDate[]
}): LearnedFact<{ weekdays: number[] }> {
  const uses: FactUse[] = ['proteinNudge']
  const first = input.workoutDates.toSorted()[0]
  const thisMonday = weekDates(input.today)[0] ?? input.today
  const firstMonday = first === undefined ? thisMonday : (weekDates(first)[0] ?? first)
  const fullWeeks = Math.round(
    (Date.parse(thisMonday) - Date.parse(firstMonday)) / (7 * 24 * 60 * 60 * 1000),
  )
  if (first === undefined || fullWeeks < config.dayMinWeeks) {
    return learning(uses, { unit: 'weeks', have: Math.max(fullWeeks, 0), need: config.dayMinWeeks })
  }
  const weeks = Math.min(fullWeeks, config.dayWeeks)
  const from = addDays(thisMonday, -7 * weeks)
  const dates = new Set(input.workoutDates.filter((date) => date >= from && date < thisMonday))
  const counts = Array.from({ length: 7 }, () => 0)
  for (const date of dates) counts[weekday(date) - 1] = (counts[weekday(date) - 1] ?? 0) + 1
  return {
    status: 'known',
    uses,
    basis: { unit: 'weeks', count: weeks, from, to: addDays(thisMonday, -1) },
    value: {
      weekdays: counts.flatMap((count, index) =>
        count / weeks >= config.dayShare ? [index + 1] : [],
      ),
    },
    action: null,
  }
}

/**
 * The usual start time of the last `startWorkouts` workouts with a clock, as the local
 * hour and minute of their median start; `steady` when `startSteadyShare` of
 * them start within `startSteadyHours` of it.
 */
export function startTime(input: {
  entries: readonly WorkoutSummaryEntry[]
  timeZone: string
}): LearnedFact<{ hour: number; minute: number; steady: boolean }> {
  const uses: FactUse[] = ['nudgeHour']
  const recent = input.entries
    .filter(({ workout }) => hasClock(workout))
    .toSorted((a, b) => Date.parse(b.workout.startedAt) - Date.parse(a.workout.startedAt))
    .slice(0, config.startWorkouts)
  const last = recent[0]
  const oldest = recent.at(-1)
  if (last === undefined || oldest === undefined || recent.length < config.startMinWorkouts) {
    return learning(uses, {
      unit: 'workouts',
      have: recent.length,
      need: config.startMinWorkouts,
    })
  }
  const starts = recent.map(({ workout }) => localHour(workout.startedAt, input.timeZone))
  const middle = median(starts)
  const near = starts.filter((start) => Math.abs(start - middle) <= config.startSteadyHours)
  const minutes = Math.round(middle * 60)
  return {
    status: 'known',
    uses,
    basis: {
      unit: 'workouts',
      count: recent.length,
      from: toLocalDate(oldest.workout.startedAt, input.timeZone),
      to: toLocalDate(last.workout.startedAt, input.timeZone),
    },
    value: {
      hour: Math.floor(minutes / 60) % 24,
      minute: minutes % 60,
      steady: near.length / starts.length >= config.startSteadyShare,
    },
    action: null,
  }
}

export interface RestGap {
  localDate: LocalDate
  plannedS: number
  actualS: number
  // The exercise is in the current plan, so `plannedS` is what the plan says now.
  inPlan: boolean
}

/**
 * The rests between consecutive working sets of one slot, weight and reps
 * only, outside supersets (whose rest falls between rounds): the time from
 * one set's completion to the next less `repS` a rep of the later set, against
 * the planned rest. That is what the current plan gives the exercise now (on
 * the workout's own day first), not what it gave then, so a changed plan is
 * compared with the habit at once (M9-04); for an exercise outside the plan it
 * is the rest the slot had. Gaps longer than the fun facts' `restMaxS` are
 * breaks, not rests, and two sets with the same time were not timed
 * (`loggedLaterAt`).
 */
export function restGaps(input: {
  entries: readonly WorkoutSummaryEntry[]
  exerciseRestS: (exerciseId: string) => number | null
  planRests: readonly PlanRest[]
  timeZone: string
}): RestGap[] {
  return input.entries.flatMap(({ workout, summary }) =>
    summary.exercises.flatMap(({ slot, sets }) => {
      if (slot.supersetGroup !== null) return []
      const inPlan = input.planRests.filter(({ exerciseId }) => exerciseId === slot.exerciseId)
      const planned = inPlan.find(({ planDayId }) => planDayId === workout.planDayId) ?? inPlan[0]
      const plannedS =
        planned?.restS ?? restSeconds(slot.restS, input.exerciseRestS(slot.exerciseId))
      const working = sets.filter(
        (set) => set.kind !== 'warmup' && set.durationS === null && set.completedAt !== null,
      )
      return working.slice(1).flatMap((set, index) => {
        const before = working[index]?.completedAt ?? null
        if (before === null || set.completedAt === null) return []
        const gapS = (Date.parse(set.completedAt) - Date.parse(before)) / 1000
        if (gapS <= 0 || gapS > domainConfig.funFacts.restMaxS) return []
        return [
          {
            localDate: toLocalDate(workout.startedAt, input.timeZone),
            plannedS,
            actualS: Math.max(gapS - set.reps * config.repS, 0),
            inPlan: planned !== undefined,
          },
        ]
      })
    }),
  )
}

// The rests of the last `restWorkouts` workout days with one.
function recentRests(gaps: readonly RestGap[]): RestGap[] {
  const days = [...new Set(gaps.map(({ localDate }) => localDate))]
    .toSorted()
    .slice(-config.restWorkouts)
  return gaps.filter(({ localDate }) => days.includes(localDate))
}

/**
 * How long the user really rests against the planned rest, over the rests of
 * the last `restWorkouts` workouts (`restGaps`, any order): those of the
 * current plan's exercises once there are enough of them, else all. From the
 * plan's own it suggests moving every rest of the plan (`planRests`) by the
 * median difference when it is at least `restChangeS` and `restChangeShare` of
 * the planned rest; `changes` are the new rests. Once they are applied the
 * difference is gone, and so is the suggestion.
 */
export function restHabit(
  gaps: readonly RestGap[],
  planRests: readonly PlanRest[],
): LearnedFact<
  { plannedS: number; actualS: number },
  { kind: 'shiftRest'; byS: number; changes: PlanRestChange[] }
> {
  const uses: FactUse[] = ['restTimer']
  const ofPlan = recentRests(gaps.filter(({ inPlan }) => inPlan))
  const enoughOfPlan = ofPlan.length >= config.restMinGaps
  const recent = enoughOfPlan ? ofPlan : recentRests(gaps)
  const days = recent.map(({ localDate }) => localDate).toSorted()
  const from = days[0]
  const to = days.at(-1)
  if (from === undefined || to === undefined || recent.length < config.restMinGaps) {
    return learning(uses, { unit: 'rests', have: recent.length, need: config.restMinGaps })
  }
  const plannedS = median(recent.map((gap) => gap.plannedS))
  const differenceS = median(recent.map((gap) => gap.actualS - gap.plannedS))
  const byS = Math.round(differenceS / config.restRoundS) * config.restRoundS
  const worthIt =
    Math.abs(differenceS) >= config.restChangeS &&
    Math.abs(differenceS) >= plannedS * config.restChangeShare
  const changes = enoughOfPlan && worthIt ? shiftedRests(planRests, byS) : []
  return {
    status: 'known',
    uses,
    basis: { unit: 'rests', count: recent.length, from, to },
    value: { plannedS, actualS: Math.round(plannedS + differenceS) },
    action: changes.length > 0 ? { kind: 'shiftRest', byS, changes } : null,
  }
}

export interface LiftPace {
  exerciseId: string
  kgPerMonth: number
  // `kgPerMonth` as a share of the lift's mean estimated 1RM, in percent.
  pctPerMonth: number
}

/**
 * The fastest and the slowest of the lifts measured by estimated 1RM, by the
 * least-squares trend of the last `paceWeeks` weeks as a share of each
 * lift's level. A lift counts with `paceMinPoints` workouts over at least
 * `paceMinDays`; it takes two such lifts to compare.
 */
export function liftPace(input: {
  today: LocalDate
  lifts: readonly JourneyLift[]
}): LearnedFact<{ fastest: LiftPace; slowest: LiftPace }> {
  const uses: FactUse[] = ['plateau']
  const from = addDays(input.today, -7 * config.paceWeeks)
  const counted = input.lifts.flatMap(({ exerciseId, measure, points }) => {
    const recent = points.filter(({ localDate }) => localDate >= from)
    const first = recent[0]
    const last = recent.at(-1)
    if (measure !== 'e1rm' || first === undefined || last === undefined) return []
    if (recent.length < config.paceMinPoints) return []
    if (
      (Date.parse(last.localDate) - Date.parse(first.localDate)) / 86_400_000 <
      config.paceMinDays
    )
      return []
    const kgPerMonth =
      slopeKgPerDay(recent.map(({ localDate, value }) => ({ localDate, weightKg: value }))) *
      DAYS_PER_MONTH
    const meanKg = recent.reduce((total, { value }) => total + value, 0) / recent.length
    return [
      {
        pace: { exerciseId, kgPerMonth, pctPerMonth: (kgPerMonth / meanKg) * 100 },
        from: first.localDate,
        to: last.localDate,
        workouts: recent.map(({ workoutId }) => workoutId),
      },
    ]
  })
  const sorted = counted.toSorted((a, b) => b.pace.pctPerMonth - a.pace.pctPerMonth)
  const fastest = sorted[0]
  const slowest = sorted.at(-1)
  if (fastest === undefined || slowest === undefined || sorted.length < 2) {
    return learning(uses, { unit: 'lifts', have: sorted.length, need: 2 })
  }
  return {
    status: 'known',
    uses,
    basis: {
      unit: 'workouts',
      count: new Set(sorted.flatMap(({ workouts }) => workouts)).size,
      from: sorted.map((each) => each.from).toSorted()[0] ?? fastest.from,
      to:
        sorted
          .map((each) => each.to)
          .toSorted()
          .at(-1) ?? fastest.to,
    },
    value: { fastest: fastest.pace, slowest: slowest.pace },
    action: null,
  }
}
