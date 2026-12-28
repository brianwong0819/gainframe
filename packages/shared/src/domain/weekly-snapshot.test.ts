import { describe, expect, it } from 'vitest'

import { BUILT_IN_EXERCISES } from '../built-in-exercises.ts'
import { bodyMeasurementSchema } from '../schemas/body-measurement.ts'
import { localDateSchema } from '../schemas/row.ts'
import { weeklyReportReplySchema, weeklySnapshotSchema } from '../schemas/weekly-summary.ts'
import type { Workout, WorkoutExercise, WorkoutSet } from '../schemas/workout.ts'
import type { DailyWeight } from './body-weight.ts'
import { intakeCheck } from './food-check.ts'
import { exerciseMuscles } from './muscle-volume.ts'
import { addDays } from './nutrition.ts'
import { fillFacts } from './plateau-snapshot.ts'
import {
  hasActivity,
  onTargetDay,
  reportDate,
  reportWeekStart,
  weeklySnapshot,
} from './weekly-snapshot.ts'
import { loadRules } from './workout.ts'
import { summarizeHistory } from './workout-summary.ts'

const date = (text: string) => localDateSchema.parse(text)
const monday = date('2026-11-23')
const row = {
  userId: null,
  createdAt: '2026-11-01T10:00:00.000Z',
  updatedAt: '2026-11-01T10:00:00.000Z',
  deletedAt: null,
}

const byName = (nameEn: string) => {
  const exercise = BUILT_IN_EXERCISES.find((each) => each.nameEn === nameEn)
  if (exercise === undefined) throw new Error(nameEn)
  return exercise
}
const bench = byName('Barbell bench press')
const squat = byName('Back squat')

let nextId = 0
const uuid = () => {
  nextId += 1
  return `01960000-0000-7000-8000-${String(nextId).padStart(12, '0')}`
}

// One finished workout a day, each with working sets (exercise, weight, reps).
function training(days: readonly [string, readonly (readonly [string, number, number])[]][]) {
  const workouts: Workout[] = []
  const slots: WorkoutExercise[] = []
  const sets: WorkoutSet[] = []
  for (const [day, done] of days) {
    const workout: Workout = {
      ...row,
      id: uuid(),
      startedAt: `${day}T10:00:00.000Z`,
      endedAt: `${day}T11:00:00.000Z`,
      planDayId: null,
      localDate: date(day),
      note: null,
      restStartedAt: null,
      restEndsAt: null,
    }
    workouts.push(workout)
    const slotOf = new Map<string, WorkoutExercise>()
    done.forEach(([exerciseId, weightKg, reps], position) => {
      let slot = slotOf.get(exerciseId)
      if (slot === undefined) {
        slot = {
          ...row,
          id: uuid(),
          workoutId: workout.id,
          exerciseId,
          position: slotOf.size,
          supersetGroup: null,
          note: null,
          repsMin: 6,
          repsMax: 10,
          restS: null,
          planNote: null,
        }
        slotOf.set(exerciseId, slot)
        slots.push(slot)
      }
      sets.push({
        ...row,
        id: uuid(),
        workoutExerciseId: slot.id,
        workoutId: workout.id,
        exerciseId,
        position,
        weightKg,
        reps,
        kind: 'working',
        rpe: null,
        durationS: null,
        distanceM: null,
        level: null,
        energyKcal: null,
        avgHeartRateBpm: null,
        inclinePct: null,
        floors: null,
        completedAt: `${day}T10:30:00.000Z`,
      })
    })
  }
  const entries = summarizeHistory({ workouts, slots, sets, load: loadRules([]) })
  return { workouts, sets, entries, muscles: exerciseMuscles([]) }
}

const benchSets = (weightKg: number, count: number) =>
  Array.from({ length: count }, () => [bench.id, weightKg, 8] as const)

// Two workouts in the week before, three in the reported week; the second
// bench session of the week is a record.
const log = training([
  ['2026-11-17', benchSets(60, 3)],
  ['2026-11-19', benchSets(60, 3)],
  ['2026-11-23', benchSets(60, 4)],
  ['2026-11-25', benchSets(62.5, 4)],
  ['2026-11-27', [...benchSets(60, 2), [squat.id, 80, 6]]],
])

const fed = (proteinG: number, kcal: number, mainMeals = 3) => ({
  proteinG,
  kcal,
  meals: mainMeals,
  mainMeals,
})
const unlogged = fed(0, 0, 0)
const targets = { proteinG: 120, kcal: 2800 }
// Monday to Sunday: trained Monday, Wednesday and Friday.
const foodDays = [
  fed(130, 2900), // trained, on target
  fed(100, 2900), // protein missed
  fed(125, 2700), // trained, protein met, energy within 5 % under
  unlogged,
  fed(90, 2500), // trained, protein missed
  fed(140, 2600), // energy 200 under: outside the tolerance
  unlogged,
]

const weights = (entries: readonly [string, number][]): DailyWeight[] =>
  entries.map(([day, weightKg]) => ({ localDate: date(day), weightKg }))

function snapshotOf(overrides: Partial<Parameters<typeof weeklySnapshot>[0]> = {}) {
  return weeklySnapshot({
    weekStart: monday,
    ...log,
    lighterWeeks: [],
    measurements: [],
    weights: weights([
      ['2026-11-17', 60],
      ['2026-11-20', 60.2],
      ['2026-11-24', 60.3],
      ['2026-11-28', 60.5],
    ]),
    foodDays,
    targets,
    phase: 'bulk',
    ...overrides,
  })
}

describe('reportWeekStart', () => {
  it('is the Monday of the last full week', () => {
    expect(reportWeekStart(date('2026-11-30'))).toBe('2026-11-23')
    expect(reportWeekStart(date('2026-12-06'))).toBe('2026-11-23')
    expect(reportWeekStart(date('2026-11-29'))).toBe('2026-11-16')
  })
})

describe('reportDate', () => {
  it('is the next Monday where the job runs after the week has ended', () => {
    expect(reportDate(date('2026-11-30'), 'Asia/Kuala_Lumpur')).toBe('2026-12-07')
    expect(reportDate(date('2026-12-06'), 'Asia/Kuala_Lumpur')).toBe('2026-12-07')
    expect(reportDate(date('2026-12-06'), 'Europe/London')).toBe('2026-12-07')
  })

  it('is the run a week later where it is still Sunday when the job runs', () => {
    expect(reportDate(date('2026-11-30'), 'America/New_York')).toBe('2026-12-13')
    expect(reportDate(date('2026-12-06'), 'America/New_York')).toBe('2026-12-13')
  })
})

describe('onTargetDay', () => {
  const at = (kcal: number) => fed(120, kcal)
  it('needs 95% of the protein target and a meal', () => {
    expect(onTargetDay(fed(114, 3000), targets, 'bulk')).toBe(true)
    expect(onTargetDay(fed(113, 3000), targets, 'bulk')).toBe(false)
    expect(onTargetDay({ ...fed(130, 3000), meals: 0 }, targets, 'bulk')).toBe(false)
  })

  it('reads energy by the phase, within the tolerance', () => {
    expect(onTargetDay(at(2660), targets, 'bulk')).toBe(true)
    expect(onTargetDay(at(2659), targets, 'bulk')).toBe(false)
    expect(onTargetDay(at(3500), targets, null)).toBe(true)
    expect(onTargetDay(at(2940), targets, 'cut')).toBe(true)
    expect(onTargetDay(at(2941), targets, 'cut')).toBe(false)
    expect(onTargetDay(at(2000), targets, 'cut')).toBe(true)
    expect(onTargetDay(at(2940), targets, 'maintain')).toBe(true)
    expect(onTargetDay(at(2659), targets, 'maintain')).toBe(false)
  })
})

describe('weeklySnapshot', () => {
  it('counts the week against the week before', () => {
    const { facts, weekEnd, zones } = snapshotOf()
    expect(weekEnd).toBe('2026-11-29')
    expect(facts.workouts).toEqual({ value: 3, unit: 'workouts' })
    expect(facts.trained_days).toEqual({ value: 3, unit: 'days' })
    expect(facts.sets_done).toEqual({ value: 11, unit: 'sets' })
    expect(facts.workouts_prev).toEqual({ value: 2, unit: 'workouts' })
    expect(facts.sets_prev).toEqual({ value: 6, unit: 'sets' })
    expect(facts.records?.value).toBeGreaterThanOrEqual(1)
    expect(facts.sets_week_chest).toEqual({ value: 10, unit: 'sets' })
    expect(facts.sets_week_quads).toEqual({ value: 1, unit: 'sets' })
    expect(zones.chest).toBe('target')
    expect(zones.quads).toBe('low')
  })

  it('compares the food log with the targets, and protein on training days', () => {
    const { facts } = snapshotOf()
    expect(facts.logged_days?.value).toBe(5)
    expect(facts.protein_days_met?.value).toBe(3)
    expect(facts.on_target_days?.value).toBe(2)
    expect(facts.trained_days_protein_met?.value).toBe(2)
    expect(facts.protein_avg).toEqual({ value: 117, unit: 'g' })
    expect(facts.kcal_avg).toEqual({ value: 2720, unit: 'kcal' })
    expect(facts.kcal_vs_target).toEqual({ value: -80, unit: 'kcalDelta' })
  })

  it('leaves out what needs targets when the user set none', () => {
    const { facts } = snapshotOf({ targets: null })
    expect(facts.logged_days?.value).toBe(5)
    expect(facts.kcal_avg?.value).toBe(2720)
    expect(facts.on_target_days).toBeUndefined()
    expect(facts.protein_target).toBeUndefined()
    expect(facts.trained_days_protein_met).toBeUndefined()
  })

  // Five days logged in full, two with lunch alone (Tuesday, and Friday, a training day).
  const lunch = fed(40, 700, 1)
  const full = fed(125, 2850)
  const halfLogged = [full, lunch, full, full, lunch, full, full]

  it('judges a week with half-logged days as the protein card does', () => {
    const { facts } = snapshotOf({ foodDays: halfLogged })
    const card = intakeCheck(halfLogged, targets)
    expect(card.full).toMatchObject({ averageProteinG: 125, kcalVsTarget: 50 })
    expect(facts.protein_avg?.value).toBe(card.full.averageProteinG)
    expect(facts.kcal_vs_target?.value).toBe(card.full.kcalVsTarget)
    expect(facts.kcal_avg?.value).toBe(2850)
    expect(facts.protein_days_met?.value).toBe(card.proteinMetDays)
    expect(facts.logged_days?.value).toBe(card.proteinDays)
    expect(facts.on_target_days?.value).toBe(5)
    // Friday's dinner is unknown, so nothing is said about the training days.
    expect(facts.trained_days_protein_met).toBeUndefined()
    expect(snapshotOf({ foodDays: halfLogged, targets: null }).facts).toMatchObject({
      logged_days: { value: 5 },
      kcal_avg: { value: 2850 },
    })
  })

  it('counts a half-logged day that met the protein target, outside the averages', () => {
    const shake = fed(130, 1200, 1)
    const { facts } = snapshotOf({ foodDays: [shake, full, full, full, full, full, full] })
    expect(facts.logged_days?.value).toBe(7)
    expect(facts.protein_days_met?.value).toBe(7)
    expect(facts.trained_days_protein_met?.value).toBe(3)
    expect(facts.kcal_vs_target?.value).toBe(50)
  })

  it('says food was logged, and nothing about eating, when no day is full', () => {
    const { facts } = snapshotOf({
      foodDays: [lunch, lunch, ...Array<typeof lunch>(5).fill(unlogged)],
    })
    expect(facts.logged_days?.value).toBe(2)
    for (const name of ['protein_avg', 'kcal_avg', 'kcal_vs_target', 'on_target_days']) {
      expect(facts[name], name).toBeUndefined()
    }
  })

  it('reads how many meals are usual from the weeks before', () => {
    const twoMeals = fed(80, 1900, 2)
    const week = Array.from({ length: 7 }, () => ({ ...twoMeals }))
    expect(snapshotOf({ foodDays: week }).facts.kcal_avg?.value).toBe(1900)
    const before = Array.from({ length: 21 }, () => ({ ...full }))
    const { facts } = snapshotOf({ foodDays: [...before, ...week] })
    expect(facts.kcal_avg).toBeUndefined()
    expect(facts.logged_days?.value).toBe(7)
  })

  it('compares the week’s average weight with the week before', () => {
    const { facts } = snapshotOf()
    expect(facts.weigh_ins?.value).toBe(2)
    expect(facts.weight_avg).toEqual({ value: 60.4, unit: 'kg' })
    expect(facts.weight_change).toEqual({ value: 0.3, unit: 'kgDelta' })
    expect(facts.weight_change_pct).toEqual({ value: 0.5, unit: 'pctDelta' })
    const alone = snapshotOf({ weights: weights([['2026-11-24', 60.3]]) }).facts
    expect(alone.weight_avg?.value).toBe(60.3)
    expect(alone.weight_change).toBeUndefined()
  })

  const lighterFrom = (startsOn: string, deletedAt: string | null = null) => [
    { startsOn: date(startsOn), endsOn: addDays(date(startsOn), 6), deletedAt },
  ]

  it('leaves the week before out when any of its workouts was a lighter one', () => {
    // Only the second of its two workouts.
    const after = snapshotOf({ lighterWeeks: lighterFrom('2026-11-18') })
    expect(after.afterLighterWeek).toBe('ranOn')
    expect(snapshotOf({ lighterWeeks: lighterFrom('2026-11-16') }).afterLighterWeek).toBe('ended')
    const usual = snapshotOf().facts
    expect([usual.workouts_prev?.value, usual.sets_prev?.value]).toEqual([2, 6])
    expect(after.facts).toEqual(
      Object.fromEntries(Object.entries(usual).filter(([name]) => !name.endsWith('_prev'))),
    )
    // Taken back, or over before its first workout.
    for (const lighterWeeks of [lighterFrom('2026-11-18', 'deleted'), lighterFrom('2026-11-10')]) {
      expect(snapshotOf({ lighterWeeks })).toEqual(snapshotOf())
    }
  })

  const measured = (day: string, cm: Partial<Record<'waist' | 'leftArm' | 'chest', number>>) =>
    Object.entries(cm).map(([site, valueCm]) =>
      bodyMeasurementSchema.parse({
        ...row,
        id: uuid(),
        measuredAt: `${day}T00:00:00.000Z`,
        localDate: day,
        site,
        valueCm,
      }),
    )
  // The tape on two days eight weeks apart, the second in the reported week,
  // with the weight flat around each.
  const tape = (waist: number, leftArm: number, chest: number, gainKg = 2.4) => ({
    measurements: [
      ...measured('2026-09-29', { waist: 75, leftArm: 30, chest: 90 }),
      ...measured('2026-11-24', { waist: 75 + waist, leftArm: 30 + leftArm, chest: 90 + chest }),
    ],
    weights: weights([
      ['2026-09-28', 58],
      ['2026-09-30', 58],
      ['2026-11-23', 58 + gainKg],
      ['2026-11-25', 58 + gainKg],
    ]),
  })

  it('says what the weight gained likely is, with its figures', () => {
    const { gain, facts } = snapshotOf(tape(0.8, 0.9, 1.5))
    expect(gain).toBe('muscle')
    expect(facts).toMatchObject({
      gain_weeks: { value: 8, unit: 'weeks' },
      gain_weight: { value: 2.4, unit: 'kgDelta' },
      gain_waist: { value: 0.8, unit: 'cmDelta' },
      gain_arm: { value: 0.9, unit: 'cmDelta' },
      gain_chest: { value: 1.5, unit: 'cmDelta' },
    })
    expect(fillFacts('腰{gain_waist}，手臂{gain_arm}厘米', facts, 'zh')).toBe(
      '腰 +0.8 cm，手臂 +0.9 厘米',
    )
    expect(fillFacts('waist {gain_waist}, arms {gain_arm} cm', facts, 'en')).toBe(
      'waist +0.8 cm, arms +0.9 cm',
    )
    expect(snapshotOf(tape(2.5, 0.2, 0)).gain).toBe('waist')
  })

  it.each([
    ['no measurements', {}],
    ['a gain between the two', tape(1.8, 0.9, 0)],
    ['too little weight gained', tape(0, 1, 1, 0.5)],
    ['weight lost', tape(-1, 0, 0, -2)],
  ])('says nothing about the gain with %s', (_, overrides) => {
    const snapshot = snapshotOf(overrides)
    expect(snapshot).not.toHaveProperty('gain')
    expect(Object.keys(snapshot.facts).filter((name) => name.startsWith('gain_'))).toEqual([])
  })

  it('gives a verdict in the week that brought it, and not again', () => {
    const gains = (overrides: ReturnType<typeof tape>) =>
      ['2026-11-16', '2026-11-23', '2026-11-30'].map(
        (weekStart) => snapshotOf({ ...overrides, weekStart: date(weekStart) }).gain,
      )
    expect(gains(tape(0.8, 0.9, 1.5))).toEqual([undefined, 'muscle', undefined])
    // A lighter week's report has no text, so its verdict comes a week later;
    // the same for a week without a workout or a meal.
    const lighterWeeks = lighterFrom('2026-11-23')
    const next = { ...tape(0.8, 0.9, 1.5), weekStart: date('2026-11-30') }
    expect(snapshotOf({ ...next, lighterWeeks }).gain).toBe('muscle')
    expect(snapshotOf({ ...next, entries: [] }).gain).toBe('muscle')
    const fedBefore = [...Array.from({ length: 7 }, () => fed(130, 2900)), ...foodDays]
    expect(snapshotOf({ ...next, entries: [], foodDays: fedBefore }).gain).toBeUndefined()
    // Measured on Sunday, with the second weigh-in near it two days later.
    const late = {
      measurements: [
        ...measured('2026-09-29', { waist: 75, leftArm: 30 }),
        ...measured('2026-11-29', { waist: 75.5, leftArm: 31 }),
      ],
      weights: weights([
        ['2026-09-28', 58],
        ['2026-09-30', 58],
        ['2026-11-28', 60.4],
        ['2026-12-01', 60.4],
      ]),
    }
    expect(gains(late)).toEqual([undefined, undefined, 'muscle'])
  })

  it.each([
    ['an ordinary week', {}],
    [
      'a gain verdict after a lighter week',
      { ...tape(0.8, 0.9, 1.5), lighterWeeks: lighterFrom('2026-11-16') },
    ],
  ])('parses as a snapshot, and fills in every fact: %s', (_, overrides) => {
    const snapshot = weeklySnapshotSchema.parse(snapshotOf(overrides))
    const text = Object.keys(snapshot.facts)
      .map((name) => `{${name}}`)
      .join(' ')
    expect(fillFacts(text, snapshot.facts, 'zh')).not.toBeNull()
    expect(fillFacts('{records}', snapshot.facts, 'en')).toMatch(/^\d+ records?$/)
  })

  it('has nothing to report for a week without a workout or a meal', () => {
    const empty = snapshotOf({ weekStart: addDays(monday, 14), foodDays: Array(7).fill(unlogged) })
    expect(hasActivity(empty)).toBe(false)
    expect(hasActivity(snapshotOf())).toBe(true)
  })
})

describe('weeklyReportReplySchema', () => {
  const { facts } = snapshotOf()
  const text = (summary: string) => ({
    zh: { summary, next: '下周每次练完把蛋白补到 {protein_target}。' },
    en: { summary: 'You trained {workouts}.', next: 'Eat {protein_target} after each session.' },
  })

  it('takes four English sentences that name every kind of fact', () => {
    // The shape of a full report: 16 references, whose names count as written.
    const summary =
      'You trained {workouts} last week against {workouts_prev} the week before, and did {sets_done} in total compared with {sets_prev}, with {records} along the way. ' +
      'Your quads only reached {sets_week_quads}, which is below the {zone_target_min} to {zone_high} a week that build muscle, while your chest and your back were both inside that zone. ' +
      'Eating was on target on {on_target_days} of the {logged_days} you logged, and you met your protein target on {trained_days_protein_met} of {trained_days} training days, which holds back what that training can build. ' +
      'Your body weight changed by {weight_change_pct}, inside the target of {target_rate_min_pct} to {target_rate_max_pct} a week.'
    expect(summary.length).toBeGreaterThan(600)
    const reply = { ...text('练了 {workouts}。'), en: { summary, next: 'Train your legs twice.' } }
    const named = Object.fromEntries(
      [...summary.matchAll(/\{(\w+)\}/g)].map(([, name = '']) => [
        name,
        { value: 1, unit: 'sets' as const },
      ]),
    )
    expect(weeklyReportReplySchema({ ...facts, ...named }).safeParse(reply).success).toBe(true)
  })

  it('accepts references and rejects a number written out', () => {
    expect(weeklyReportReplySchema(facts).safeParse(text('练了 {workouts}。')).success).toBe(true)
    expect(weeklyReportReplySchema(facts).safeParse(text('练了 3 次。')).success).toBe(false)
    expect(weeklyReportReplySchema(facts).safeParse(text('练了 {sessions}。')).success).toBe(false)
  })
})
