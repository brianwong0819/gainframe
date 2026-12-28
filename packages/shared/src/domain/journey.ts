import { BUILT_IN_EXERCISES } from '../built-in-exercises.ts'
import { domainConfig } from '../config.ts'
import type { Exercise } from '../schemas/exercise.ts'
import type { Meal, MealItem } from '../schemas/food.ts'
import type { LocalDate } from '../schemas/row.ts'
import type { Workout, WorkoutSet } from '../schemas/workout.ts'
import {
  daysBetween,
  type DailyWeight,
  type TrendPoint,
  weighInsNeeded,
  weightTrend,
} from './body-weight.ts'
import { proteinMet } from './food-check.ts'
import { fullDays, mainMealCount } from './full-days.ts'
import { addDays, nutritionTotals } from './nutrition.ts'
import { weekDates } from './week.ts'
import type { FoodDay } from './weekly-snapshot.ts'
import { loadRules } from './workout.ts'
import {
  type StrengthMeasure,
  type StrengthPoint,
  strengthHistory,
  type WorkoutSummaryEntry,
} from './workout-summary.ts'

const config = domainConfig.journey

export type JourneyFoodDay = FoodDay & { localDate: LocalDate }

export interface JourneyLift {
  exerciseId: string
  // 'e1rm' in kg, or 'reps' for a bodyweight exercise.
  measure: Extract<StrengthMeasure, 'e1rm' | 'reps'>
  // Its `strengthHistory` by `measure`, oldest first.
  points: readonly StrengthPoint[]
}

/**
 * Each logged exercise's strength history over the finished workouts, by its
 * estimated 1RM, or by reps for a bodyweight exercise. An exercise that is
 * neither built in nor in `custom` is left out. "Since day one", "What it
 * knows about you" and the coach read the same lifts.
 */
export function journeyLifts(input: {
  workouts: readonly Workout[]
  sets: readonly WorkoutSet[]
  custom: readonly Exercise[]
}): JourneyLift[] {
  const known = new Set([...BUILT_IN_EXERCISES, ...input.custom].map(({ id }) => id))
  const load = loadRules(input.custom)
  const finished = input.workouts.filter(({ endedAt }) => endedAt !== null)
  return [...new Set(input.sets.map(({ exerciseId }) => exerciseId))]
    .filter((exerciseId) => known.has(exerciseId))
    .map((exerciseId) => {
      const measure = load.isBodyweight(exerciseId) ? 'reps' : 'e1rm'
      const points = strengthHistory({ exerciseId, workouts: finished, sets: input.sets, measure })
      return { exerciseId, measure, points }
    })
}

// A day with the number of its main meals, which tells a full day from one
// logged in part (`fullDays`).
export type LoggedFoodDay = JourneyFoodDay & { mainMeals: number }

// The protein and energy of each day with a live meal.
export function journeyFoodDays(
  meals: readonly Meal[],
  items: readonly MealItem[],
): LoggedFoodDay[] {
  const itemsByMeal = Map.groupBy(items, ({ mealId }) => mealId)
  return [...Map.groupBy(meals, ({ localDate }) => localDate)].map(([localDate, day]) => ({
    localDate,
    meals: day.length,
    mainMeals: mainMealCount(day.map(({ mealType }) => mealType)),
    ...nutritionTotals(day.flatMap(({ id }) => itemsByMeal.get(id) ?? [])),
  }))
}

export interface JourneyInput {
  today: LocalDate
  // The finished workouts, as `summarizeHistory` returns them.
  entries: readonly WorkoutSummaryEntry[]
  lifts: readonly JourneyLift[]
  // One weight per day, oldest first (`dailyWeights`).
  weights: readonly DailyWeight[]
  // The days with their food totals; a day may be missing or have no meal.
  foodDays: readonly LoggedFoodDay[]
  // Null until the daily targets are set.
  proteinTargetG: number | null
}

export interface WeightJourney {
  // The seven-day averages from the first counted weigh-in on.
  trend: TrendPoint[]
  firstDate: LocalDate
  // The average of the weigh-ins of the first seven days.
  firstKg: number
  latest: TrendPoint
  // Weigh-ins still to come before the app shows a 7-day average; until then
  // the latest weigh-in is shown, as on Today and the weight page.
  needed: number
  // Null while `needed`, and while the first seven days and the latest seven overlap.
  changeKg: number | null
  kgPerWeek: number | null
}

export interface WeekFigures {
  // Averages of the days with a weigh-in or of the full days of food
  // (`fullDays`); null with none. Today's meals are left out, since the day is
  // not over.
  weightKg: number | null
  proteinG: number | null
  kcal: number | null
  workouts: number
  // Completed sets other than warm-ups.
  workingSets: number
  // The average length of the workouts; null with none.
  sessionS: number | null
}

export interface LiftJourney extends JourneyLift {
  first: StrengthPoint
  // The highest value so far, so a lighter week does not hide the progress.
  best: StrengthPoint
  // (best - first) / first.
  change: number
}

export type ProteinDay = 'met' | 'missed' | 'unlogged'

export interface GridDay {
  localDate: LocalDate
  // From day one to today; the grid's other days are blank.
  inSpan: boolean
  trained: boolean
  // Null without a protein target.
  protein: ProteinDay | null
}

export interface GridWeek {
  monday: LocalDate
  days: GridDay[]
  // Its finished workouts, oldest first.
  workouts: WorkoutSummaryEntry[]
}

export interface Journey {
  dayOne: LocalDate
  // Day one is day 1.
  day: number
  workouts: number
  // Null without a weigh-in from a week before day one on.
  weight: WeightJourney | null
  // The first seven days against the last seven; null until `compareMinDays`.
  compare: { first: WeekFigures; last: WeekFigures } | null
  lifts: LiftJourney[]
  // One week per column, Monday first, from day one's week to today's.
  grid: GridWeek[]
  // Weeks in a row with at least `streakWorkouts` workouts. The current
  // week counts once it has them; until then it does not break the streak.
  streakWeeks: number
  // Days since day one with a meal logged and with the protein target met;
  // null without a target.
  protein: { loggedDays: number; metDays: number } | null
}

const mean = (values: readonly number[]) =>
  values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length

const oldestFirst = (entries: readonly WorkoutSummaryEntry[]) =>
  entries.toSorted((a, b) => Date.parse(a.workout.startedAt) - Date.parse(b.workout.startedAt))

const inRange = (date: LocalDate, from: LocalDate, to: LocalDate) => date >= from && date <= to

function weightJourney(weights: readonly DailyWeight[], dayOne: LocalDate): WeightJourney | null {
  const counted = weights.filter(
    ({ localDate }) => localDate >= addDays(dayOne, -config.weighInLeadDays),
  )
  const trend = weightTrend(counted)
  const first = trend[0]
  const latest = trend.at(-1)
  if (first === undefined || latest === undefined) return null
  const firstWeek = counted.filter(({ localDate }) => daysBetween(first.localDate, localDate) < 7)
  const firstKg = mean(firstWeek.map(({ weightKg }) => weightKg)) ?? first.weightKg
  const days = daysBetween(first.localDate, latest.localDate)
  const needed = weighInsNeeded(weights)
  const changeKg = needed > 0 || days < 7 ? null : latest.averageKg - firstKg
  return {
    trend,
    firstDate: first.localDate,
    firstKg,
    latest,
    needed,
    changeKg,
    kgPerWeek: changeKg === null ? null : changeKg / (days / 7),
  }
}

// `foodSpan` is the span whose food log tells which days of the week are full.
function weekFigures(
  input: JourneyInput,
  from: LocalDate,
  foodSpan: { from: LocalDate; to: LocalDate },
): WeekFigures {
  const to = addDays(from, 6)
  const entries = input.entries.filter(({ workout }) => inRange(workout.localDate, from, to))
  const eaten = fullDays(
    input.foodDays.filter(
      ({ localDate }) => inRange(localDate, foodSpan.from, foodSpan.to) && localDate < input.today,
    ),
  ).full.filter(({ localDate }) => inRange(localDate, from, to))
  const durations = entries.flatMap(({ summary }) =>
    summary.durationS === null ? [] : [summary.durationS],
  )
  return {
    weightKg: mean(
      input.weights
        .filter(({ localDate }) => inRange(localDate, from, to))
        .map(({ weightKg }) => weightKg),
    ),
    proteinG: mean(eaten.map(({ proteinG }) => proteinG)),
    kcal: mean(eaten.map(({ kcal }) => kcal)),
    workouts: entries.length,
    workingSets: entries
      .flatMap(({ summary }) => summary.exercises)
      .flatMap(({ sets }) => sets)
      .filter(({ kind }) => kind !== 'warmup').length,
    sessionS: mean(durations),
  }
}

function liftJourneys(lifts: readonly JourneyLift[]): LiftJourney[] {
  return lifts
    .flatMap((lift): LiftJourney[] => {
      const first = lift.points[0]
      if (first === undefined || lift.points.length < config.liftMinWorkouts) return []
      const best = lift.points.reduce((top, point) => (point.value > top.value ? point : top))
      return [{ ...lift, first, best, change: (best.value - first.value) / first.value }]
    })
    .toSorted((a, b) => b.points.length - a.points.length)
    .slice(0, config.lifts)
}

/** The weeks from day one's week to today's, each with its finished workouts. */
export function journeyWeeks(
  entries: readonly WorkoutSummaryEntry[],
  dayOne: LocalDate,
  today: LocalDate,
): { monday: LocalDate; workouts: WorkoutSummaryEntry[] }[] {
  const sorted = oldestFirst(entries)
  const first = weekDates(dayOne)[0] ?? dayOne
  const count = Math.floor(daysBetween(first, today) / 7) + 1
  return Array.from({ length: count }, (_, index) => {
    const monday = addDays(first, index * 7)
    const sunday = addDays(monday, 6)
    return {
      monday,
      workouts: sorted.filter(({ workout }) => inRange(workout.localDate, monday, sunday)),
    }
  })
}

/** Weeks in a row, ending now, with at least `streakWorkouts` workouts. */
export function streakWeeks(weeks: readonly { workouts: readonly unknown[] }[]): number {
  const full = weeks.map(({ workouts }) => workouts.length >= config.streakWorkouts)
  if (full.at(-1) === false) full.pop()
  const broken = full.lastIndexOf(false)
  return full.length - 1 - broken
}

/**
 * What "Since day one" shows ("Since day one" in docs/design/journey.md):
 * the day count from the first finished workout, the body weight since then,
 * the first week against the last seven days, each main lift's first and best
 * value, the consistency grid with the weekly streak, and the protein days.
 * Null before the first finished workout. Each section is null or empty when
 * its data is missing, so the page can say what will appear instead.
 */
export function journey(input: JourneyInput): Journey | null {
  const { today } = input
  const sorted = oldestFirst(input.entries)
  const dayOne = sorted[0]?.workout.localDate
  if (dayOne === undefined) return null
  const day = daysBetween(dayOne, today) + 1

  const food = new Map(input.foodDays.map((each) => [each.localDate, each]))
  const trained = new Set(sorted.map(({ workout }) => workout.localDate))
  const target = input.proteinTargetG
  const proteinOf = (localDate: LocalDate): ProteinDay | null => {
    if (target === null) return null
    const eaten = food.get(localDate)
    if (eaten === undefined || eaten.meals === 0) return 'unlogged'
    // Today is not over, so it counts only at the full target, as on Today.
    const met = localDate === today ? eaten.proteinG >= target : proteinMet(eaten, target)
    return met ? 'met' : 'missed'
  }
  const weeks = journeyWeeks(sorted, dayOne, today)
  const grid = weeks.map(({ monday, workouts }) => ({
    monday,
    workouts,
    days: weekDates(monday).map((localDate) => ({
      localDate,
      inSpan: inRange(localDate, dayOne, today),
      trained: trained.has(localDate),
      protein: proteinOf(localDate),
    })),
  }))
  const spanDays = grid.flatMap(({ days }) => days).filter(({ inSpan }) => inSpan)

  return {
    dayOne,
    day,
    workouts: sorted.length,
    weight: weightJourney(input.weights, dayOne),
    compare:
      day < config.compareMinDays
        ? null
        : {
            first: weekFigures(input, dayOne, {
              from: dayOne,
              to: addDays(dayOne, config.foodHabitDays - 1),
            }),
            last: weekFigures(input, addDays(today, -6), {
              from: addDays(today, -config.foodHabitDays),
              to: today,
            }),
          },
    lifts: liftJourneys(input.lifts),
    grid,
    streakWeeks: streakWeeks(weeks),
    protein:
      target === null
        ? null
        : {
            loggedDays: spanDays.filter(({ protein }) => protein !== 'unlogged').length,
            metDays: spanDays.filter(({ protein }) => protein === 'met').length,
          },
  }
}
