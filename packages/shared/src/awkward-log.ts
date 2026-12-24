// One log that holds every shape that has broken a rule (M9-12; L-082 to L-088
// in docs/archive/lessons.md). For tests only: `awkward-log.test.ts` runs the rules over
// it, and the web app's tests load it into Dexie. A new shape that breaks a rule
// is added here, so every other rule meets it too.
import { builtInId } from './built-in-exercises.ts'
import { addDays } from './domain/nutrition.ts'
import { toKg } from './domain/weight-unit.ts'
import { type BodyMeasurement, bodyMeasurementSchema } from './schemas/body-measurement.ts'
import { type BodyMetric, bodyMetricSchema } from './schemas/body-metric.ts'
import { exerciseSchema } from './schemas/exercise.ts'
import { type Meal, type MealItem, mealItemSchema, mealSchema } from './schemas/food.ts'
import { lighterWeekSchema } from './schemas/lighter-week.ts'
import { planDaySchema, planItemSchema, planSchema } from './schemas/plan.ts'
import { type LocalDate, localDateSchema } from './schemas/row.ts'
import {
  type Workout,
  type WorkoutExercise,
  workoutExerciseSchema,
  workoutSchema,
  type WorkoutSet,
  type WeightUnit,
  workoutSetSchema,
} from './schemas/workout.ts'

export const AWKWARD_TODAY = localDateSchema.parse('2026-12-22')
export const AWKWARD_ZONE = 'Asia/Kuala_Lumpur'

export const AWKWARD = {
  // Barbell, off the 2.5 kg grid, and twice in the plan day: heavy, then light.
  bench: builtInId(1),
  // A dumbbell lighter than one weight step (2 kg).
  raise: builtInId(27),
  // Barbell with a drop set; a few steps from the bottom, where shares round.
  press: builtInId(23),
  // Shown in pounds; skipped in some workouts, so its return from a break is
  // still going on when the lighter week starts.
  row: builtInId(17),
  // In the plan, mostly skipped.
  legPress: builtInId(45),
  calves: builtInId(58),
  // A superset; the curl is swapped mid-way twice, which splits the pushdown.
  curl: builtInId(33),
  pushdown: builtInId(38),
  cableCurl: builtInId(37),
  // Bodyweight, timed and cardio.
  pushUp: builtInId(7),
  plank: builtInId(158),
  treadmill: builtInId(165),
  // The user's own, deleted since.
  sled: '00000000-0000-7000-9000-990000000001',
} as const
type ExerciseKey = keyof typeof AWKWARD

let lastId = 0
function row() {
  lastId += 1
  return {
    id: `00000000-0000-7000-9000-${String(lastId).padStart(12, '0')}`,
    userId: null,
    createdAt: '2026-08-01T00:00:00.000Z',
    updatedAt: '2026-08-01T00:00:00.000Z',
    deletedAt: null,
  }
}
const daysAgo = (days: number) => addDays(AWKWARD_TODAY, -days)
// `minutes` after the local midnight of a day, in Malaysia (UTC+8).
const instant = (days: number, minutes: number) =>
  new Date(Date.parse(`${daysAgo(days)}T00:00:00.000+08:00`) + minutes * 60_000).toISOString()

const plan = planSchema.parse({ ...row(), name: 'Full body', activatedAt: instant(118, 0) })
const planDay = planDaySchema.parse({ ...row(), planId: plan.id, name: 'Every time', position: 0 })

interface PlanSlot {
  exercise: ExerciseKey
  sets: number
  superset?: number
}
// One day, trained three times a week.
const PLAN = {
  bench: { exercise: 'bench', sets: 3 },
  benchLight: { exercise: 'bench', sets: 2 },
  raise: { exercise: 'raise', sets: 3 },
  press: { exercise: 'press', sets: 3 },
  row: { exercise: 'row', sets: 3 },
  legPress: { exercise: 'legPress', sets: 3 },
  calves: { exercise: 'calves', sets: 1 },
  curl: { exercise: 'curl', sets: 3, superset: 1 },
  pushdown: { exercise: 'pushdown', sets: 3, superset: 1 },
  pushUp: { exercise: 'pushUp', sets: 2 },
  plank: { exercise: 'plank', sets: 2 },
  treadmill: { exercise: 'treadmill', sets: 1 },
} satisfies Record<string, PlanSlot>
const planned: readonly PlanSlot[] = Object.values(PLAN)
const RANGE = { repsMin: 8, repsMax: 12 }

const planItems = planned.map(({ exercise, sets, superset = null }, position) =>
  planItemSchema.parse({
    ...row(),
    ...RANGE,
    planId: plan.id,
    planDayId: planDay.id,
    exerciseId: AWKWARD[exercise],
    position,
    supersetGroup: superset,
    targetSets: sets,
    restS: null,
    note: null,
  }),
)

// A slot's completed sets: "w20x8 61x8 d30x8" is a warm-up, a working and a drop
// set in kg, "100lbx10" one in pounds, "40s" a hold or a cardio bout. `from` is
// the round the slot starts at after a swap.
interface SlotLog {
  exercise: ExerciseKey
  sets: string
  superset?: number
  from?: number
}

function setValues(text: string) {
  const [, prefix, amount, unit, reps] = /^([wd]?)([\d.]+)(lb|s)?(?:x(\d+))?$/.exec(text) ?? []
  if (amount === undefined) throw new Error(`Not a set: ${text}`)
  const timed = unit === 's'
  return {
    kind: prefix === 'w' ? 'warmup' : prefix === 'd' ? 'drop' : 'working',
    weightKg: timed ? 0 : toKg(Number(amount), unit === 'lb' ? 'lb' : 'kg'),
    reps: timed ? 0 : Number(reps),
    durationS: timed ? Number(amount) : null,
  }
}

const workouts: Workout[] = []
const slots: WorkoutExercise[] = []
const sets: WorkoutSet[] = []

function train(days: number, done: readonly SlotLog[]) {
  const start = 19 * 60
  let minute = start
  const id = row().id
  for (const [position, { exercise, superset = null, from = 0, sets: text }] of done.entries()) {
    const slot = workoutExerciseSchema.parse({
      ...row(),
      ...RANGE,
      workoutId: id,
      exerciseId: AWKWARD[exercise],
      position,
      supersetGroup: superset,
      note: null,
      restS: null,
      planNote: null,
    })
    slots.push(slot)
    for (const [index, each] of text.split(' ').entries()) {
      minute += 2
      sets.push(
        workoutSetSchema.parse({
          ...row(),
          ...setValues(each),
          workoutExerciseId: slot.id,
          workoutId: id,
          exerciseId: slot.exerciseId,
          position: from + index,
          rpe: null,
          completedAt: instant(days, minute),
          distanceM: null,
          level: null,
          energyKcal: null,
          avgHeartRateBpm: null,
          inclinePct: null,
          floors: null,
        }),
      )
    }
  }
  workouts.push(
    workoutSchema.parse({
      ...row(),
      id,
      startedAt: instant(days, start),
      endedAt: instant(days, minute + 1),
      planDayId: planDay.id,
      localDate: daysAgo(days),
      note: null,
      restStartedAt: null,
      restEndsAt: null,
    }),
  )
}

const repeat = (count: number, set: string) => Array.from({ length: count }, () => set).join(' ')

// A workout by the plan. A slot left out was skipped; `swapped` is a workout
// whose curl gave way to the cable curl after the first round.
function trainPlan(
  days: number,
  done: Partial<Record<keyof typeof PLAN, string>>,
  swapped = false,
) {
  const all = Object.entries<PlanSlot>(PLAN).flatMap(([key, { exercise, superset }]): SlotLog[] => {
    const text = done[key as keyof typeof PLAN]
    if (text === undefined) return []
    const slot = { exercise, sets: text, ...(superset !== undefined && { superset }) }
    if (!swapped || superset === undefined) return [slot]
    const [first = '', ...later] = text.split(' ')
    if (exercise === 'curl') return [{ ...slot, sets: first }]
    return [
      { ...slot, sets: first },
      { exercise: 'cableCurl', sets: repeat(2, '15x12'), superset: 2, from: 1 },
      { exercise, sets: later.join(' '), superset: 2, from: 1 },
    ]
  })
  train(days, all)
}

const always = {
  raise: '1x15 1x15 1x14',
  calves: '60x12',
  curl: repeat(3, '12x12'),
  pushUp: '0x15 0x14',
  plank: '40s 40s',
  treadmill: '900s',
}

// Three times a week, the bench press rising to its best.
const firstBlock = [118, 116, 114, 111, 109, 107, 104, 102, 100, 97, 95, 93, 90, 88]
for (const [index, days] of firstBlock.entries()) {
  const bench = 56 + 2.5 * Math.floor(index / 3)
  trainPlan(days, {
    ...always,
    bench: `w20x8 w40x5 ${repeat(3, `${String(bench)}x8`)}`,
    benchLight: '45x12 45x12',
    press: '40x10 40x10 40x9 d36x6',
    row: repeat(3, '100lbx10'),
    // Warm-ups inside the superset, for one of its members.
    curl: `w6x8 ${always.curl}`,
    pushdown: '25x12 25x12 25x11',
    ...(index % 5 === 0 && { legPress: repeat(3, '120x10') }),
  })
}
// Outside the plan: an exercise the user deleted since.
train(87, [{ exercise: 'sled', sets: '80x10' }])

// Two breaks close together, one light workout between them.
const lighterStart = {
  ...always,
  bench: `w20x8 ${repeat(3, '58.5x8')}`,
  benchLight: '40x12 40x12',
  press: '36x10 36x10 36x9 d32x6',
  pushdown: '22.5x12 22.5x12 22.5x12',
}
trainPlan(60, { ...lighterStart, row: repeat(3, '90lbx10') })
trainPlan(35, { ...lighterStart, row: repeat(3, '80lbx10') })
trainPlan(33, { ...lighterStart, pushdown: '25x10 25x10 25x10' })
trainPlan(30, { ...lighterStart, pushdown: '25x10 25x10 25x10', press: repeat(3, '40x10') })

// A lighter week straight after, in which the pushdown went up in weight.
const lighterWeek = lighterWeekSchema.parse({
  ...row(),
  startsOn: daysAgo(28),
  endsOn: daysAgo(22),
})
for (const days of [28, 26, 23]) {
  trainPlan(days, {
    raise: '1x15 1x15',
    calves: '60x12',
    curl: '12x12 12x12',
    pushUp: '0x15',
    plank: '40s',
    treadmill: '900s',
    bench: 'w20x8 58.5x8 58.5x8',
    benchLight: '40x12',
    press: '40x10 40x10',
    row: '80lbx10 80lbx10',
    pushdown: days === 23 ? '27.5x12 27.5x12' : '25x12 25x12',
  })
}

// Three times a week again: the bench press is stuck at the bottom of its range,
// in both slots.
for (const [index, days] of [21, 19, 16, 14, 12, 9, 7, 5, 2].entries()) {
  trainPlan(
    days,
    {
      ...always,
      bench: `w20x8 w40x5 ${repeat(3, '61x8')}`,
      benchLight: '50x8 50x8',
      press: `${repeat(3, days <= 5 ? '41x12' : '41x10')} d36x6`,
      row: repeat(3, `${String(Math.min(105, 85 + 5 * index))}lbx12`),
      // The split pushdown sets its record in its second slot.
      pushdown:
        days === 5
          ? '30x12 30x12 30x13'
          : days === 2
            ? '30x12 30x12 30x11'
            : '27.5x12 27.5x12 27.5x11',
      ...(days === 9 && { legPress: repeat(3, '120x10') }),
    },
    days <= 5,
  )
}

// Yesterday holds only partial records, which must not take a conclusion away:
// a workout that stopped after its warm-up, one meal, and a tape measurement of
// other places than before.
trainPlan(1, { bench: 'w20x8' })

const measurements: BodyMeasurement[] = [
  { days: 70, cm: { waist: 72, leftArm: 30, rightArm: 30.5 } },
  { days: 27, cm: { waist: 72.5, leftArm: 30.8, rightArm: 31.2 } },
  { days: 1, cm: { waist: 73, chest: 92 } },
].flatMap(({ days, cm }) =>
  Object.entries(cm).map(([site, valueCm]) =>
    bodyMeasurementSchema.parse({
      ...row(),
      measuredAt: instant(days, 8 * 60),
      localDate: daysAgo(days),
      site,
      valueCm,
    }),
  ),
)

// Gaining 0.28 kg a week, with a day in four not weighed.
const weighIns: BodyMetric[] = Array.from({ length: 119 }, (_, index) => 118 - index)
  .filter((days) => days % 4 !== 3)
  .map((days) =>
    bodyMetricSchema.parse({
      ...row(),
      measuredAt: instant(days, 8 * 60),
      localDate: daysAgo(days),
      weightKg: Math.round((60 + 0.04 * (118 - days)) * 10) / 10,
      bodyFatPct: null,
      skeletalMuscleKg: null,
      fatMassKg: null,
      source: 'manual',
    }),
  )

const MENU = [
  { mealType: 'breakfast', hour: 8, name: 'Roti canai', proteinG: 20, kcal: 700 },
  { mealType: 'lunch', hour: 13, name: 'Nasi campur', proteinG: 45, kcal: 1000 },
  { mealType: 'dinner', hour: 20, name: 'Ayam goreng', proteinG: 65, kcal: 1200 },
] as const
/** What a day holds when all of it was logged. */
export const AWKWARD_FULL_DAY = { kcal: 2900, proteinG: 130 }

const meals: Meal[] = []
const mealItems: MealItem[] = []
for (let days = 60; days >= 1; days -= 1) {
  // Two days not logged; every fourth day, and yesterday, only its lunch was.
  if (days === 17 || days === 18) continue
  const eaten = days % 4 === 1 ? MENU.slice(1, 2) : MENU
  for (const { mealType, hour, ...food } of eaten) {
    const meal = mealSchema.parse({
      ...row(),
      eatenAt: instant(days, hour * 60),
      localDate: daysAgo(days),
      mealType,
      name: null,
      photoKey: null,
    })
    meals.push(meal)
    mealItems.push(
      mealItemSchema.parse({
        ...row(),
        ...food,
        mealId: meal.id,
        position: 0,
        grams: 300,
        source: 'manual',
        aiRaw: null,
      }),
    )
  }
}

const sled = exerciseSchema.parse({
  ...row(),
  id: AWKWARD.sled,
  deletedAt: instant(80, 0),
  nameZh: null,
  nameEn: 'Sled push',
  muscle: 'quads',
  secondaryMuscles: ['glutes'],
  equipment: 'other',
  defaultRestS: 90,
  cues: null,
  logType: 'weight_reps',
})

/** The rows as they stood at the end of `day`; the plan was there from the start. */
export function awkwardLog(day: LocalDate = AWKWARD_TODAY) {
  const upTo = <T extends { localDate: LocalDate }>(rows: readonly T[]) =>
    rows.filter(({ localDate }) => localDate <= day)
  const trained = upTo(workouts)
  const trainedIds = new Set(trained.map(({ id }) => id))
  const eaten = upTo(meals)
  const eatenIds = new Set(eaten.map(({ id }) => id))
  return {
    workouts: trained,
    slots: slots.filter(({ workoutId }) => trainedIds.has(workoutId)),
    sets: sets.filter(({ workoutId }) => trainedIds.has(workoutId)),
    lighterWeeks: [lighterWeek].filter(({ startsOn }) => startsOn <= day),
    measurements: upTo(measurements),
    weighIns: upTo(weighIns),
    meals: eaten,
    mealItems: mealItems.filter(({ mealId }) => eatenIds.has(mealId)),
    custom: [sled],
    plans: [plan],
    planDays: [planDay],
    planItems,
    units: new Map<string, WeightUnit>([[AWKWARD.row, 'lb']]),
  }
}
