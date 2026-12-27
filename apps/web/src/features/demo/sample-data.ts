import {
  addDays,
  BUILT_IN_EXERCISES,
  builtInId,
  type BodyMeasurement,
  type BodyMetric,
  dailyProteinG,
  dailyWeights,
  exerciseMuscles,
  fillFacts,
  type LocalDate,
  loadRules,
  mainMealCount,
  type Meal,
  type MealDay,
  type MealItem,
  type NutritionTotals,
  PLAN_TEMPLATES,
  type Plan,
  type PlanDay,
  type PlanItem,
  type PlateauAnalysisRow,
  plateauSnapshot,
  plateauVerdict,
  type Profile,
  reportFoodStart,
  reportWeekStart,
  SAMPLE_MENU,
  SAMPLE_COACH_TURN,
  SAMPLE_PLATEAU_ANALYSIS,
  SAMPLE_REPORT,
  strengthHistory,
  summarizeHistory,
  toLocalDate,
  type TrainingLog,
  type WeeklySummaryRow,
  weeklySnapshot,
  type Workout,
  type WorkoutExercise,
  type WorkoutSet,
} from '@gainframe/shared'

import { newId } from '../../db/id'
import type { CoachTurn } from '../../db/schema'
import type { Locale } from '../../i18n/locale'

// The sample data a stranger can load on an empty device (M7-01): eight weeks
// of a beginner on the full-body template, three workouts a week with double
// progression, the bench press flat for the last four weeks, three meals and
// a snack a day of local food, a weigh-in six mornings a week, a report
// for each full week and the bench press plateau analysis. Dates count back from the day
// it is loaded, so the data is always recent. The report and analysis figures
// come from the same rules the server runs over these rows; only their
// wording is stored in advance, so loading the sample never calls a model.

const DAY_MS = 24 * 60 * 60 * 1000
const MINUTE_MS = 60 * 1000

export const demoConfig = {
  weeks: 8,
  template: 'full-body-beginner',
  // Local minutes after midnight.
  workoutStart: 19 * 60,
  weighIn: 7 * 60 + 30,
  setEveryS: 150,
  // Days of each week counted from day one: every other day, three times a
  // week. Counted from day one rather than set on weekdays, so the first
  // workout is always day one and "Since day one" reads the same day count
  // whichever weekday the sample is loaded (the intro page quotes it).
  trainingDays: [0, 2, 4],
  startWeightKg: 62,
  gainPerWeekKg: 0.28,
  // Day-to-day noise by weekday, Sunday first; the same every week, so each
  // week's average rises by the gain alone. No weigh-in on Sundays.
  weightNoiseKg: [0, 0.2, -0.1, 0.3, -0.2, 0.1, -0.3],
  skippedWeekday: 0,
  // Tape measurements every other week: where each site starts and its gain
  // each time, the waist rising least.
  measureEveryDays: 14,
  measurementsCm: [
    { site: 'chest', start: 91, gain: 0.6 },
    { site: 'leftArm', start: 30.2, gain: 0.3 },
    { site: 'rightArm', start: 30.5, gain: 0.3 },
    { site: 'waist', start: 74.5, gain: 0.2 },
  ],
  // From Monday to Friday breakfast is this option of the menu (oats), so the
  // sample has a usual breakfast to show (M9-01); weekends vary.
  weekdayBreakfast: 1,
  // Two recent days whose lunch and dinner held half the usual protein, so the
  // sample also shows days short of the target. Their energy stays, which the
  // gain and the energy target are judged by.
  shortDaysAgo: [4, 10],
  shortProteinShare: 0.5,
  // The bench press stops rising this many sessions before the latest.
  benchFlatSessions: 6,
} as const

// Each exercise of the template: its first working weight and the step it
// rises by once the top of its rep range is reached.
const START = new Map(
  (
    [
      [43, 40, 2.5],
      [1, 32.5, 2.5],
      [17, 35, 2.5],
      [53, 25, 2.5],
      [27, 5, 1],
      [33, 8, 1],
      [51, 40, 2.5],
      [24, 12, 2],
      [14, 35, 2.5],
      [45, 80, 5],
      [4, 14, 2],
      [38, 15, 2.5],
    ] as const
  ).map(([exercise, kg, step]) => [builtInId(exercise), { kg, step }]),
)

const BENCH = builtInId(1)

export interface DemoData {
  plans: Plan[]
  planDays: PlanDay[]
  planItems: PlanItem[]
  workouts: Workout[]
  workoutExercises: WorkoutExercise[]
  workoutSets: WorkoutSet[]
  meals: Meal[]
  mealItems: MealItem[]
  profiles: Profile[]
  bodyMetrics: BodyMetric[]
  bodyMeasurements: BodyMeasurement[]
  weeklySummaries: WeeklySummaryRow[]
  plateauAnalyses: PlateauAnalysisRow[]
  coachTurns: CoachTurn[]
}

// A small seeded generator (mulberry32), so the same day always gives the
// same sample.
function seeded(seed: number) {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Midnight of `now`'s day in `timeZone`, as epoch milliseconds.
function localMidnight(now: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(now)
  const part = (type: string) => Number(parts.find((entry) => entry.type === type)?.value ?? 0)
  const sinceMidnight = (part('hour') * 3600 + part('minute') * 60 + part('second')) * 1000
  return now.getTime() - sinceMidnight - now.getUTCMilliseconds()
}

const weekday = (date: LocalDate) => new Date(`${date}T12:00:00.000Z`).getUTCDay()

const row = (at: number) => {
  const stamp = new Date(at).toISOString()
  return { id: newId(at), userId: null, createdAt: stamp, updatedAt: stamp, deletedAt: null }
}

// The weight and reps of an exercise's `session`th workout under double
// progression: one more rep each time up to the top of the range, then one
// step heavier from the bottom again.
function progression(
  exerciseId: string,
  repsMin: number,
  repsMax: number,
  session: number,
): { kg: number; reps: number } {
  const start = START.get(exerciseId) ?? { kg: 20, step: 2.5 }
  const cycle = repsMax - repsMin + 1
  return {
    kg: start.kg + Math.floor(session / cycle) * start.step,
    reps: repsMin + (session % cycle),
  }
}

// The bench press: the same double progression until `peak`, then the peak
// weight for a rep or one fewer, never beating the peak.
function benchSet(repsMin: number, repsMax: number, session: number, peak: number) {
  if (session <= peak) return progression(BENCH, repsMin, repsMax, session)
  const best = progression(BENCH, repsMin, repsMax, peak)
  return { kg: best.kg, reps: session % 3 === 0 ? best.reps : best.reps - 1 }
}

/** The sample rows for a device in `timeZone`, loaded at `now`, named in `locale`. */
export function demoData({
  now,
  timeZone,
  locale,
}: {
  now: Date
  timeZone: string
  locale: Locale
}): DemoData {
  const random = seeded(20261210)
  const midnight = localMidnight(now, timeZone)
  const at = (daysAgo: number, minute: number) => midnight - daysAgo * DAY_MS + minute * MINUTE_MS
  const dateOf = (instant: number) => toLocalDate(new Date(instant).toISOString(), timeZone)
  const today = dateOf(midnight)
  const firstDay = demoConfig.weeks * 7
  const name = (entry: { zh: string; en: string }) => (locale === 'zh' ? entry.zh : entry.en)

  // The plan: a copy of the template, active since the first day.
  const template = PLAN_TEMPLATES.find(({ id }) => id === demoConfig.template)
  if (template === undefined) throw new Error(`No plan template ${demoConfig.template}`)
  const planStart = at(firstDay + 1, 21 * 60)
  const plan: Plan = {
    ...row(planStart),
    name: name({ zh: template.nameZh, en: template.nameEn }),
    activatedAt: new Date(planStart).toISOString(),
  }
  const planDays: PlanDay[] = []
  const planItems: PlanItem[] = []
  for (const [dayIndex, day] of template.days.entries()) {
    const planDay: PlanDay = {
      ...row(planStart + dayIndex),
      planId: plan.id,
      name: name({ zh: day.nameZh, en: day.nameEn }),
      position: dayIndex,
    }
    planDays.push(planDay)
    for (const [position, item] of day.items.entries()) {
      planItems.push({
        ...row(planStart + dayIndex),
        ...item,
        planId: plan.id,
        planDayId: planDay.id,
        position,
        supersetGroup: null,
        restS: null,
        note: null,
      })
    }
  }

  // The workouts: the training days before today from day one, the day after
  // the plan was made, alternating the plan's days.
  const dayOne = firstDay - 1
  const trainingDays: number[] = []
  for (let daysAgo = dayOne; daysAgo >= 1; daysAgo -= 1) {
    if ((demoConfig.trainingDays as readonly number[]).includes((dayOne - daysAgo) % 7)) {
      trainingDays.push(daysAgo)
    }
  }
  const benchSessions = trainingDays.filter((_, index) => index % 2 === 0).length
  const benchPeak = benchSessions - 1 - demoConfig.benchFlatSessions
  const sessions = new Map<string, number>()
  const workouts: Workout[] = []
  const workoutExercises: WorkoutExercise[] = []
  const workoutSets: WorkoutSet[] = []
  for (const [index, daysAgo] of trainingDays.entries()) {
    const day = template.days[index % template.days.length]
    const planDay = planDays[index % planDays.length]
    if (day === undefined || planDay === undefined) continue
    const start = at(daysAgo, demoConfig.workoutStart)
    let clock = start
    const workout: Workout = {
      ...row(start),
      startedAt: new Date(start).toISOString(),
      endedAt: null,
      planDayId: planDay.id,
      localDate: dateOf(start),
      note: null,
      restStartedAt: null,
      restEndsAt: null,
    }
    for (const [position, item] of day.items.entries()) {
      const slot: WorkoutExercise = {
        ...row(start + position),
        workoutId: workout.id,
        exerciseId: item.exerciseId,
        position,
        supersetGroup: null,
        note: null,
        repsMin: item.repsMin,
        repsMax: item.repsMax,
        restS: null,
        planNote: null,
      }
      workoutExercises.push(slot)
      const session = sessions.get(item.exerciseId) ?? 0
      sessions.set(item.exerciseId, session + 1)
      const target =
        item.exerciseId === BENCH
          ? benchSet(item.repsMin, item.repsMax, session, benchPeak)
          : progression(item.exerciseId, item.repsMin, item.repsMax, session)
      for (let set = 0; set < item.targetSets; set += 1) {
        clock += demoConfig.setEveryS * 1000
        // The last set of three or more falls one rep short above the range's start.
        const short = set === item.targetSets - 1 && set >= 2 && target.reps > item.repsMin
        workoutSets.push({
          ...row(clock),
          workoutExerciseId: slot.id,
          workoutId: workout.id,
          exerciseId: item.exerciseId,
          position: set,
          kind: 'working',
          weightKg: target.kg,
          reps: short ? target.reps - 1 : target.reps,
          rpe: null,
          durationS: null,
          distanceM: null,
          level: null,
          energyKcal: null,
          avgHeartRateBpm: null,
          inclinePct: null,
          floors: null,
          completedAt: new Date(clock).toISOString(),
        })
      }
    }
    workouts.push({ ...workout, endedAt: new Date(clock + 2 * MINUTE_MS).toISOString() })
  }

  // Meals: each day's breakfast, lunch, snack and dinner, today's up to now.
  const meals: Meal[] = []
  const mealItems: MealItem[] = []
  for (let daysAgo = firstDay; daysAgo >= 0; daysAgo -= 1) {
    for (const mealType of ['breakfast', 'lunch', 'snack', 'dinner'] as const) {
      const { at: minute, options } = SAMPLE_MENU[mealType]
      const picked = Math.floor(random() * options.length)
      const eaten = at(daysAgo, minute)
      const day = weekday(dateOf(eaten))
      const usual = mealType === 'breakfast' && day >= 1 && day <= 5
      const choice = options[usual ? demoConfig.weekdayBreakfast : picked] ?? []
      if (eaten > now.getTime()) continue
      const meal: Meal = {
        ...row(eaten),
        eatenAt: new Date(eaten).toISOString(),
        localDate: dateOf(eaten),
        mealType,
        name: null,
        photoKey: null,
      }
      meals.push(meal)
      const share =
        (demoConfig.shortDaysAgo as readonly number[]).includes(daysAgo) &&
        (mealType === 'lunch' || mealType === 'dinner')
          ? demoConfig.shortProteinShare
          : 1
      for (const [position, item] of choice.entries()) {
        mealItems.push({
          ...row(eaten + position),
          mealId: meal.id,
          position,
          name: name(item),
          grams: item.grams,
          proteinG: Math.round(item.proteinG * share),
          kcal: item.kcal,
          source: 'manual',
          aiRaw: null,
        })
      }
    }
  }

  // Weigh-ins: six mornings a week, rising at the bulking rate.
  const bodyMetrics: BodyMetric[] = []
  for (let daysAgo = firstDay; daysAgo >= 0; daysAgo -= 1) {
    const measured = at(daysAgo, demoConfig.weighIn)
    const day = weekday(dateOf(measured))
    if (measured > now.getTime() || day === demoConfig.skippedWeekday) continue
    const noise = demoConfig.weightNoiseKg[day] ?? 0
    const trend = demoConfig.startWeightKg + ((firstDay - daysAgo) / 7) * demoConfig.gainPerWeekKg
    bodyMetrics.push({
      ...row(measured),
      measuredAt: new Date(measured).toISOString(),
      localDate: dateOf(measured),
      weightKg: Math.round((trend + noise) * 10) / 10,
      bodyFatPct: null,
      skeletalMuscleKg: null,
      fatMassKg: null,
      source: 'manual',
    })
  }

  const bodyMeasurements: BodyMeasurement[] = []
  for (let time = 0; time * demoConfig.measureEveryDays <= firstDay; time += 1) {
    const measured = at(firstDay - time * demoConfig.measureEveryDays, demoConfig.weighIn)
    if (measured > now.getTime()) continue
    for (const { site, start, gain } of demoConfig.measurementsCm) {
      bodyMeasurements.push({
        ...row(measured),
        measuredAt: new Date(measured).toISOString(),
        localDate: dateOf(measured),
        site,
        valueCm: Math.round((start + time * gain) * 10) / 10,
      })
    }
  }

  const profile: Profile = {
    ...row(planStart),
    proteinMode: 'perKg',
    proteinValue: 1.8,
    kcalTarget: 2500,
    sex: 'male',
    birthYear: 2001,
    heightCm: 172,
    activityLevel: 'moderate',
    phase: 'bulk',
    timeZone,
    kcalTargetSetAt: new Date(planStart).toISOString(),
  }

  // The AI examples, from the same snapshots the server jobs compute.
  const weights = dailyWeights(bodyMetrics)
  const foodDays = (from: LocalDate, to: LocalDate): (NutritionTotals & MealDay)[] => {
    const days: (NutritionTotals & MealDay)[] = []
    for (let date = from; date <= to; date = addDays(date, 1)) {
      const eaten = meals.filter((meal) => meal.localDate === date)
      const ids = new Set(eaten.map(({ id }) => id))
      const items = mealItems.filter((item) => ids.has(item.mealId))
      days.push({
        proteinG: items.reduce((sum, item) => sum + item.proteinG, 0),
        kcal: items.reduce((sum, item) => sum + item.kcal, 0),
        meals: ids.size,
        mainMeals: mainMealCount(eaten.map(({ mealType }) => mealType)),
      })
    }
    return days
  }
  const targetsOn = (date: LocalDate) => {
    const proteinG = dailyProteinG(
      profile,
      weights.findLast(({ localDate }) => localDate <= date)?.weightKg,
    )
    return proteinG === null ? null : { proteinG, kcal: profile.kcalTarget }
  }
  const log: TrainingLog = {
    workouts,
    sets: workoutSets,
    slots: workoutExercises,
    muscles: exerciseMuscles([]),
    units: new Map(),
    steps: { kg: {}, lb: {} },
    lighterWeeks: [],
  }
  const stamp = now.getTime()

  // One report for each full week of the log, last week's first; only that one
  // has text.
  const entries = summarizeHistory({
    workouts,
    slots: workoutExercises,
    sets: workoutSets,
    load: loadRules([]),
  })
  const weekSnapshot = (weekStart: LocalDate) => {
    const weekEnd = addDays(weekStart, 6)
    return weeklySnapshot({
      weekStart,
      entries,
      workouts,
      sets: workoutSets,
      muscles: log.muscles,
      weights,
      foodDays: foodDays(reportFoodStart(weekStart), weekEnd),
      targets: targetsOn(weekEnd),
      phase: profile.phase,
    })
  }
  const lastWeek = reportWeekStart(today)
  const lastSnapshot = weekSnapshot(lastWeek)
  const report = { ...row(stamp), report: null, model: null, promptVersion: null }
  const weeklySummaries: WeeklySummaryRow[] = [
    { ...report, weekStart: lastWeek, snapshot: lastSnapshot, report: SAMPLE_REPORT },
  ]
  const logStart = addDays(today, -firstDay)
  for (let week = addDays(lastWeek, -7); week >= logStart; week = addDays(week, -7)) {
    weeklySummaries.push({
      ...report,
      id: newId(stamp),
      weekStart: week,
      snapshot: weekSnapshot(week),
    })
  }

  const bench = BUILT_IN_EXERCISES.find(({ id }) => id === BENCH)
  const verdict =
    bench === undefined
      ? null
      : plateauVerdict({
          log,
          exercise: bench,
          points: strengthHistory({
            exerciseId: BENCH,
            workouts,
            sets: workoutSets,
            measure: 'e1rm',
          }),
          today,
        })
  const plateauAnalyses: PlateauAnalysisRow[] =
    bench === undefined || verdict === null
      ? []
      : [
          {
            ...row(stamp),
            exerciseId: BENCH,
            bestDate: verdict.plateau.best.localDate,
            localDate: today,
            snapshot: plateauSnapshot({
              exercise: bench,
              verdict,
              weights,
              foodDays: foodDays(addDays(verdict.plateau.flatSince, 1), today),
              targets: targetsOn(today),
              phase: profile.phase,
            }),
            analysis: SAMPLE_PLATEAU_ANALYSIS,
            model: null,
            promptVersion: null,
          },
        ]

  // The coach's answer about last week, asked an hour ago.
  const HOUR_MS = 3_600_000
  const coachAnswer = fillFacts(SAMPLE_COACH_TURN[locale].answer, lastSnapshot.facts, locale)
  const coachTurns: CoachTurn[] =
    coachAnswer === null
      ? []
      : [
          {
            id: newId(stamp - HOUR_MS),
            askedAt: new Date(stamp - HOUR_MS).toISOString(),
            question: SAMPLE_COACH_TURN[locale].question,
            status: 'answered',
            answer: coachAnswer,
            reading: [...SAMPLE_COACH_TURN.reading],
            failure: null,
          },
        ]

  return {
    plans: [plan],
    planDays,
    planItems,
    workouts,
    workoutExercises,
    workoutSets,
    meals,
    mealItems,
    profiles: [profile],
    bodyMetrics,
    bodyMeasurements,
    weeklySummaries,
    plateauAnalyses,
    coachTurns,
  }
}
