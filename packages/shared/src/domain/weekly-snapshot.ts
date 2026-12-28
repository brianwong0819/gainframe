import { domainConfig } from '../config.ts'
import type { BodyMeasurement } from '../schemas/body-measurement.ts'
import type { Fact, FactUnit } from '../schemas/plateau-analysis.ts'
import type { Phase } from '../schemas/profile.ts'
import type { LocalDate } from '../schemas/row.ts'
import type { WeeklySnapshot } from '../schemas/weekly-summary.ts'
import type { Workout, WorkoutSet } from '../schemas/workout.ts'
import { type DailyWeight, daysBetween, targetRate } from './body-weight.ts'
import { intakeCheck, loggedDaysFact, NO_TARGETS, proteinMet } from './food-check.ts'
import type { MealDay } from './full-days.ts'
import { newGainReading } from './gain-verdict.ts'
import { hasLighterWorkout, type LighterDays, lighterReportWeek } from './lighter-week.ts'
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
 * The first day whose food the report on the week of `weekStart` reads
 * (`domainConfig.journey.foodHabitDays`, as "Since day one" judges a week).
 */
export function reportFoodStart(weekStart: LocalDate): LocalDate {
  return addDays(weekStart, 7 - domainConfig.journey.foodHabitDays)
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
 * finished workouts as `summarizeHistory` returns them; `foodDays` holds each
 * day up to the week's Sunday, from `reportFoodStart`: the week is judged as
 * the protein card judges it (`intakeCheck`), and the weeks before it show how
 * many meals are usual. `targets` are null when the user set none. The week
 * before is left out when it had lighter workouts, and a verdict on the weight
 * gained is there only when it is new and says muscle or waist (M5-10).
 */
export function weeklySnapshot(input: {
  weekStart: LocalDate
  entries: readonly WorkoutSummaryEntry[]
  workouts: readonly Workout[]
  sets: readonly WorkoutSet[]
  muscles: ExerciseMuscles
  lighterWeeks: readonly LighterDays[]
  weights: readonly DailyWeight[]
  measurements: readonly BodyMeasurement[]
  foodDays: readonly (FoodDay & MealDay)[]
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
  const previousStart = addDays(weekStart, -7)
  const previous = summarizeWeek(input.entries, previousStart)
  const lighterIn = (from: LocalDate) => hasLighterWorkout(input.lighterWeeks, input.workouts, from)
  const afterLighterWeek = lighterIn(previousStart)
  add('workouts', week.workouts, 'workouts')
  add('trained_days', week.trained.length, 'days')
  add('sets_done', week.setsDone, 'sets')
  if (!afterLighterWeek) {
    add('workouts_prev', previous.workouts, 'workouts')
    add('sets_prev', previous.setsDone, 'sets')
  }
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

  const weekDays = input.foodDays.slice(-7)
  const check = intakeCheck(weekDays, targets ?? NO_TARGETS, input.foodDays)
  const { averageProteinG, kcalVsTarget } = check.full
  add('logged_days', loggedDaysFact(check), 'days')
  if (averageProteinG !== null) {
    add('protein_avg', round(averageProteinG, 0), 'g')
    add('kcal_avg', round(kcalVsTarget + (targets ?? NO_TARGETS).kcal, 0), 'kcal')
  }
  if (targets !== null && check.proteinDays > 0) {
    add('protein_target', round(targets.proteinG, 0), 'g')
    add('kcal_target', round(targets.kcal, 0), 'kcal')
    if (averageProteinG !== null) add('kcal_vs_target', round(kcalVsTarget, 0), 'kcalDelta')
    add('protein_days_met', check.proteinMetDays, 'days')
    const judged = weekDays.filter((day) => !check.leftOut.includes(day))
    add('on_target_days', judged.filter((day) => onTargetDay(day, targets, phase)).length, 'days')
    // Set against the days trained, so a partly logged one would read as a miss.
    const trainedFood = weekDays.filter((_, index) =>
      week.trained.includes(addDays(weekStart, index)),
    )
    if (!trainedFood.some((day) => check.leftOut.includes(day))) {
      const met = trainedFood.filter((day) => proteinMet(day, targets.proteinG))
      add('trained_days_protein_met', met.length, 'days')
    }
  }

  const weighIns = (from: LocalDate) =>
    input.weights
      .filter(({ localDate }) => localDate >= from && localDate <= addDays(from, 6))
      .map(({ weightKg }) => weightKg)
  const thisWeek = weighIns(weekStart)
  const lastWeek = weighIns(previousStart)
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

  const gain = measuredGain(input, weekEnd)
  if (gain !== null) {
    const { value, from, to } = gain
    add('gain_weeks', Math.floor(daysBetween(from, to) / 7), 'weeks')
    add('gain_weight', value.weightKg, 'kgDelta')
    add('gain_waist', value.waistCm, 'cmDelta')
    if (value.armCm !== null) add('gain_arm', value.armCm, 'cmDelta')
    if (value.chestCm !== null) add('gain_chest', value.chestCm, 'cmDelta')
  }

  return {
    weekStart,
    weekEnd,
    phase,
    zones,
    ...(gain !== null && { gain: gain.verdict }),
    ...(afterLighterWeek && { afterLighterWeek: lighterIn(weekStart) ? 'ranOn' : 'ended' }),
    facts,
  }
}

// The week's new gain verdict, when it says what the weight gained likely is.
// The other verdicts have nothing to tell apart; the weight facts cover them.
function measuredGain(input: Parameters<typeof weeklySnapshot>[0], weekEnd: LocalDate) {
  const { measurements, weights } = input
  const toldBy = lastReportedDay(input)
  const reading = newGainReading({ weekEnd, toldBy, measurements, weights })
  const verdict = reading?.value.verdict
  return reading === null || (verdict !== 'muscle' && verdict !== 'waist')
    ? null
    : { ...reading, verdict }
}

// The Sunday of the latest earlier week whose report had text: a lighter week
// has none, and a week without a workout or a meal has no report. Looks as far
// back as `foodDays` tells the meals.
function lastReportedDay({
  weekStart,
  entries,
  workouts,
  lighterWeeks,
  foodDays,
}: Parameters<typeof weeklySnapshot>[0]): LocalDate {
  let back = 1
  for (; back < domainConfig.journey.foodHabitDays / 7; back += 1) {
    const from = addDays(weekStart, -7 * back)
    const end = foodDays.length - 7 * back
    const active =
      summarizeWeek(entries, from).workouts > 0 ||
      foodDays.slice(Math.max(0, end - 7), Math.max(0, end)).some(({ meals }) => meals > 0)
    if (active && !lighterReportWeek(lighterWeeks, workouts, from)) break
  }
  return addDays(weekStart, 6 - 7 * back)
}

/** Whether a week has anything to report: a finished workout or a logged meal. */
export function hasActivity(snapshot: WeeklySnapshot): boolean {
  return (snapshot.facts.workouts?.value ?? 0) > 0 || (snapshot.facts.logged_days?.value ?? 0) > 0
}
