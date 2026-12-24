import { domainConfig } from '../config.ts'
import type { Fact, FactUnit } from '../schemas/plateau-analysis.ts'
import type { Phase } from '../schemas/profile.ts'
import type { LocalDate } from '../schemas/row.ts'
import type { WeeklySnapshot } from '../schemas/weekly-summary.ts'
import type { Workout, WorkoutSet } from '../schemas/workout.ts'
import { type DailyWeight, targetRate } from './body-weight.ts'
import { foodCheck, proteinMet } from './food-check.ts'
import { type ExerciseMuscles, muscleVolume, muscleZone, TRAINED_MUSCLES } from './muscle-volume.ts'
import { toLocalDate } from './local-date.ts'
import { addDays, type NutritionTotals } from './nutrition.ts'
import { summarizeWeek, weekDates } from './week.ts'
import type { WorkoutSummaryEntry } from './workout-summary.ts'

export type FoodDay = NutritionTotals & { meals: number }

const round = (value: number, digits = 1) => {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

const mean = (values: readonly number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length

/** The Monday of the last full week before the week `today` falls in. */
export function reportWeekStart(today: LocalDate): LocalDate {
  return addDays(weekDates(today)[0] ?? today, -7)
}

/**
 * The user's date when the report on the week of `today` is written: the first
 * run of the weekly job after that week has ended in their zone. The job runs
 * at one instant for everyone, which is still Sunday in the Americas, so their
 * report comes with the run a week later.
 */
export function reportDate(today: LocalDate, timeZone: string): LocalDate {
  const nextMonday = addDays(reportWeekStart(today), 14)
  const dateOfRun = (utcDate: LocalDate) =>
    toLocalDate(`${utcDate}T${domainConfig.weeklyReport.runsAtUtc}`, timeZone)
  const first = dateOfRun(nextMonday)
  return first >= nextMonday ? first : dateOfRun(addDays(nextMonday, 7))
}

/**
 * Whether a day met the targets (`domainConfig.weeklyReport`): protein met,
 * and energy on the phase's side of the target or within the tolerance of
 * it. A day without a meal never does; a profile without a phase is gaining.
 */
export function onTargetDay(
  day: FoodDay,
  targets: { proteinG: number; kcal: number },
  phase: Phase | null,
): boolean {
  if (!proteinMet(day, targets.proteinG)) return false
  const tolerance = targets.kcal * domainConfig.weeklyReport.kcalTolerance
  const over = day.kcal - targets.kcal
  switch (phase ?? 'bulk') {
    case 'bulk':
      return over >= -tolerance
    case 'cut':
      return over <= tolerance
    case 'maintain':
      return Math.abs(over) <= tolerance
  }
}

/**
 * What the weekly report (M5-06) is written from: the week's workouts, sets,
 * records and sets per muscle group against the week before, the food log
 * against the targets, protein on the training days, and the body weight
 * against the week before and the phase's target rate. `entries` are the
 * finished workouts as `summarizeHistory` returns them; `foodDays` holds the
 * seven days from `weekStart`; `targets` are null when the user set none.
 */
export function weeklySnapshot(input: {
  weekStart: LocalDate
  entries: readonly WorkoutSummaryEntry[]
  workouts: readonly Workout[]
  sets: readonly WorkoutSet[]
  muscles: ExerciseMuscles
  weights: readonly DailyWeight[]
  foodDays: readonly FoodDay[]
  targets: { proteinG: number; kcal: number } | null
  phase: Phase | null
}): WeeklySnapshot {
  const { weekStart, targets, phase } = input
  const weekEnd = addDays(weekStart, 6)
  const facts: Record<string, Fact> = {}
  const add = (name: string, value: number, unit: FactUnit) => {
    facts[name] = { value, unit }
  }

  const week = summarizeWeek(input.entries, weekStart)
  const previous = summarizeWeek(input.entries, addDays(weekStart, -7))
  add('workouts', week.workouts, 'workouts')
  add('trained_days', week.trained.length, 'days')
  add('sets_done', week.setsDone, 'sets')
  add('workouts_prev', previous.workouts, 'workouts')
  add('sets_prev', previous.setsDone, 'sets')
  const records = input.entries
    .filter(({ workout }) => week.dates.includes(workout.localDate))
    .reduce((sum, { summary }) => sum + summary.recordCount, 0)
  add('records', records, 'records')

  const volume = muscleVolume({
    workouts: input.workouts,
    sets: input.sets,
    muscles: input.muscles,
    from: weekStart,
    to: weekEnd,
  })
  const zones: WeeklySnapshot['zones'] = {}
  for (const group of TRAINED_MUSCLES) {
    const { sets, directSets } = volume[group]
    if (sets === 0) continue
    add(`sets_week_${group}`, round(sets), 'sets')
    const zone = muscleZone(sets, directSets > 0)
    if (zone !== 'none') zones[group] = zone
  }
  const { zones: limits } = domainConfig.muscleVolume
  add('zone_target_min', limits.target, 'sets')
  add('zone_high', limits.high, 'sets')

  const zero = { proteinG: 0, kcal: 0 }
  const check = foodCheck(input.foodDays, targets ?? zero)
  add('logged_days', check.loggedDays, 'days')
  if (check.averageProteinG !== null) {
    add('protein_avg', round(check.averageProteinG, 0), 'g')
    add('kcal_avg', round(foodCheck(input.foodDays, zero).kcalVsTarget, 0), 'kcal')
  }
  if (targets !== null && check.loggedDays > 0) {
    const days = input.foodDays.map((day, index) => ({ day, date: addDays(weekStart, index) }))
    add('protein_target', round(targets.proteinG, 0), 'g')
    add('kcal_target', round(targets.kcal, 0), 'kcal')
    add('kcal_vs_target', round(check.kcalVsTarget, 0), 'kcalDelta')
    add('protein_days_met', check.proteinMetDays, 'days')
    add('on_target_days', days.filter(({ day }) => onTargetDay(day, targets, phase)).length, 'days')
    const trainedFed = days.filter(
      ({ day, date }) => week.trained.includes(date) && proteinMet(day, targets.proteinG),
    )
    add('trained_days_protein_met', trainedFed.length, 'days')
  }

  const weighIns = (from: LocalDate) =>
    input.weights
      .filter(({ localDate }) => localDate >= from && localDate <= addDays(from, 6))
      .map(({ weightKg }) => weightKg)
  const thisWeek = weighIns(weekStart)
  const lastWeek = weighIns(addDays(weekStart, -7))
  add('weigh_ins', thisWeek.length, 'days')
  if (thisWeek.length > 0) {
    add('weight_avg', round(mean(thisWeek)), 'kg')
    if (lastWeek.length > 0) {
      const before = mean(lastWeek)
      const change = mean(thisWeek) - before
      add('weight_change', round(change, 2), 'kgDelta')
      add('weight_change_pct', round((change / before) * 100, 2), 'pctDelta')
    }
  }
  const rate = targetRate(phase)
  add('target_rate_min_pct', rate.min, 'pctDelta')
  add('target_rate_max_pct', rate.max, 'pctDelta')

  return { weekStart, weekEnd, phase, zones, facts }
}

/** Whether a week has anything to report: a finished workout or a logged meal. */
export function hasActivity(snapshot: WeeklySnapshot): boolean {
  return (snapshot.facts.workouts?.value ?? 0) > 0 || (snapshot.facts.logged_days?.value ?? 0) > 0
}
