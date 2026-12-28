import { describe, expect, it } from 'vitest'

import { BUILT_IN_EXERCISES } from '../built-in-exercises.ts'
import {
  type Fact,
  plateauAnalysisReplySchema,
  plateauSnapshotSchema,
  referenceIssues,
} from '../schemas/plateau-analysis.ts'
import { type LocalDate, localDateSchema } from '../schemas/row.ts'
import type { Workout, WorkoutExercise, WorkoutSet } from '../schemas/workout.ts'
import { intakeCheck } from './food-check.ts'
import { exerciseMuscles, muscleVolume } from './muscle-volume.ts'
import { addDays } from './nutrition.ts'
import { plateauVerdict, type PlateauVerdict, type TrainingLog } from './plateau.ts'
import { fillFacts, plateauSnapshot } from './plateau-snapshot.ts'
import { NO_CUSTOM_STEPS } from './weight-step.ts'
import { strengthHistory } from './workout-summary.ts'

const date = (text: string) => localDateSchema.parse(text)
const today = date('2026-12-02')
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
const pullUp = byName('Pull-up')

let nextId = 0
const uuid = () => {
  nextId += 1
  return `01960000-0000-7000-8000-${String(nextId).padStart(12, '0')}`
}

// One workout a day of `days`, each with the sets (weight × reps) of one
// exercise, in a plan range of 6–10 reps.
function log(
  exerciseId: string,
  days: readonly [string, readonly (readonly [number, number])[]][],
): TrainingLog {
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
    const slot: WorkoutExercise = {
      ...row,
      id: uuid(),
      workoutId: workout.id,
      exerciseId,
      position: 0,
      supersetGroup: null,
      note: null,
      repsMin: 6,
      repsMax: 10,
      restS: null,
      planNote: null,
    }
    workouts.push(workout)
    slots.push(slot)
    done.forEach(([weightKg, reps], position) => {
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
  return {
    workouts,
    sets,
    slots,
    muscles: exerciseMuscles([]),
    units: new Map(),
    steps: NO_CUSTOM_STEPS,
    lighterWeeks: [],
  }
}

function verdictOf(
  training: TrainingLog,
  exercise: typeof bench,
  measure: 'e1rm' | 'reps',
): PlateauVerdict | null {
  const points = strengthHistory({
    exerciseId: exercise.id,
    workouts: [...training.workouts],
    sets: [...training.sets],
    measure,
  })
  return plateauVerdict({ log: training, exercise, points, today })
}

// Bench best on 11-04 (80 × 8), then four workouts that never beat it.
const benchLog = log(bench.id, [
  ['2026-10-28', [[77.5, 8]]],
  [
    '2026-11-04',
    [
      [80, 8],
      [80, 7],
    ],
  ],
  [
    '2026-11-11',
    [
      [80, 7],
      [80, 6],
    ],
  ],
  [
    '2026-11-18',
    [
      [80, 6],
      [80, 6],
    ],
  ],
  [
    '2026-11-25',
    [
      [80, 7],
      [80, 6],
    ],
  ],
  [
    '2026-12-01',
    [
      [80, 6],
      [80, 6],
    ],
  ],
])

const weighIns = (from: LocalDate, count: number, startKg: number, kgPerDay: number) =>
  Array.from({ length: count }, (_, index) => ({
    localDate: addDays(from, index * 2),
    weightKg: startKg + kgPerDay * index * 2,
  }))

describe('plateauVerdict', () => {
  it('finds a stalled lift with its span volume', () => {
    const verdict = verdictOf(benchLog, bench, 'e1rm')
    expect(verdict?.plateau.best.localDate).toBe('2026-11-04')
    expect(verdict?.plateau.workoutsSince).toBe(4)
    expect(verdict?.volume).toEqual(
      muscleVolume({
        workouts: benchLog.workouts,
        sets: benchLog.sets,
        muscles: benchLog.muscles,
        from: date('2026-11-05'),
        to: today,
      }),
    )
  })

  it('does not judge a bodyweight exercise that carried added load since its best', () => {
    const reps = (n: number) => [0, n] as const
    const days: [string, (readonly [number, number])[]][] = [
      ['2026-11-04', [reps(12)]],
      ['2026-11-11', [reps(10)]],
      ['2026-11-18', [reps(11)]],
      ['2026-12-01', [reps(10)]],
    ]
    expect(verdictOf(log(pullUp.id, days), pullUp, 'reps')).not.toBeNull()
    const loaded = log(pullUp.id, [...days.slice(0, 3), ['2026-12-01', [[5, 8]]]])
    expect(verdictOf(loaded, pullUp, 'reps')).toBeNull()
  })
})

describe('plateauSnapshot', () => {
  const verdict = verdictOf(benchLog, bench, 'e1rm')
  if (verdict === null) throw new Error('no plateau')
  const foodDays = Array.from({ length: 28 }, (_, index) => ({
    kcal: 2600,
    proteinG: index % 2 === 0 ? 150 : 110,
    carbsG: 300,
    fatG: 80,
    meals: index < 20 ? 3 : 0,
    mainMeals: index < 20 ? 3 : 0,
  }))

  it('holds the plateau, the volume, the weight trend and the food log', () => {
    const snapshot = plateauSnapshot({
      exercise: bench,
      verdict,
      weights: weighIns(date('2026-11-05'), 14, 60, 0.01),
      foodDays,
      targets: { proteinG: 130, kcal: 2700 },
      phase: 'bulk',
    })
    expect(plateauSnapshotSchema.parse(snapshot)).toEqual(snapshot)
    expect(snapshot).toMatchObject({
      exerciseId: bench.id,
      bestDate: '2026-11-04',
      measure: 'e1rm',
      advice: 'moreSets',
      adviceReason: null,
      muscle: 'chest',
      phase: 'bulk',
    })
    expect(snapshot.facts).toMatchObject({
      best_e1rm: { value: 101.3, unit: 'kg' },
      best_set_weight: { value: 80, unit: 'kg' },
      best_set_reps: { value: 8, unit: 'reps' },
      weeks_flat: { value: 4, unit: 'weeks' },
      workouts_since: { value: 4, unit: 'workouts' },
      // 8 sets in 28 days.
      sets_week_chest: { value: 2, unit: 'sets' },
      add_sets: { value: 2, unit: 'sets' },
      weight_change_week: { value: 0.07, unit: 'kgDelta' },
      target_rate_min_pct: { value: 0.25, unit: 'pctDelta' },
      logged_days: { value: 20, unit: 'days' },
      protein_days_met: { value: 10, unit: 'days' },
      protein_avg: { value: 130, unit: 'g' },
      kcal_vs_target: { value: -100, unit: 'kcalDelta' },
    })
    expect(snapshot.zones).toEqual({ chest: 'low', triceps: 'indirect', shoulders: 'indirect' })
  })

  it('judges a log with half-logged days as the protein card does', () => {
    const targets = { proteinG: 130, kcal: 2700 }
    const lunch = { proteinG: 40, kcal: 700, meals: 1, mainMeals: 1 }
    const halfLogged = foodDays.map((day, index) => (index < 20 ? day : lunch))
    const { facts } = plateauSnapshot({
      exercise: bench,
      verdict,
      weights: [],
      foodDays: halfLogged,
      targets,
      phase: 'bulk',
    })
    const card = intakeCheck(halfLogged, targets)
    expect(card).toMatchObject({ proteinDays: 20, proteinMetDays: 10 })
    expect(facts).toMatchObject({
      logged_days: { value: card.proteinDays },
      protein_days_met: { value: card.proteinMetDays },
      protein_avg: { value: card.full.averageProteinG },
      kcal_vs_target: { value: card.full.kcalVsTarget },
    })
  })

  it('writes weights in the exercise unit and leaves out what was not measured', () => {
    const inLb = { ...benchLog, units: new Map([[bench.id, 'lb' as const]]) }
    const lbVerdict = verdictOf(inLb, bench, 'e1rm')
    if (lbVerdict === null) throw new Error('no plateau')
    const snapshot = plateauSnapshot({
      exercise: bench,
      verdict: lbVerdict,
      weights: [],
      foodDays: [],
      targets: null,
      phase: null,
    })
    expect(snapshot.facts.best_set_weight).toEqual({ value: 176.4, unit: 'lb' })
    expect(snapshot.facts.weight_change_week).toBeUndefined()
    expect(snapshot.facts.protein_days_met).toBeUndefined()
    expect(snapshot.facts.logged_days).toEqual({ value: 0, unit: 'days' })
  })
})

const facts: Record<string, Fact> = {
  weeks_flat: { value: 4, unit: 'weeks' },
  sets_week_chest: { value: 3.5, unit: 'sets' },
  kcal_vs_target: { value: -150, unit: 'kcalDelta' },
  weight_change_week: { value: 0.2, unit: 'kgDelta' },
  workouts_since: { value: 1, unit: 'workouts' },
}

describe('fillFacts', () => {
  it('fills each reference with its value and unit', () => {
    const text = '{weeks_flat}, {sets_week_chest}, {kcal_vs_target}, {weight_change_week}'
    expect(fillFacts(text, facts, 'zh')).toBe('4 周, 3.5 组, -150 kcal, +0.2 kg')
    expect(fillFacts(`${text}, {workouts_since}`, facts, 'en')).toBe(
      '4 weeks, 3.5 sets, -150 kcal, +0.2 kg, 1 workout',
    )
  })

  it('leaves out a unit the words around a reference already say', () => {
    const week = {
      workouts: { value: 4, unit: 'workouts' as const },
      sets: { value: 72, unit: 'sets' as const },
      records: { value: 2, unit: 'records' as const },
      days: { value: 7, unit: 'days' as const },
      weight: { value: 60.4, unit: 'kg' as const },
    }
    const zh = (text: string) => fillFacts(text, week, 'zh')
    const en = (text: string) => fillFacts(text, week, 'en')
    expect(zh('本周训练{workouts}，完成{workouts}。')).toBe('本周训练 4 次，完成 4 次训练。')
    expect(zh('练了{workouts}次，破纪录{records}，创下{records}。')).toBe(
      '练了 4 次，破纪录 2 项，创下 2 项纪录。',
    )
    // A few words between the noun and the figure, as in the run of 2026-12-28.
    expect(zh('训练增至{workouts}，训练一共{workouts}。')).toBe('训练增至 4 次，训练一共 4 次。')
    expect(zh('训练日共{workouts}；训练后，完成{workouts}。')).toBe(
      '训练日共 4 次训练；训练后，完成 4 次训练。',
    )
    expect(zh('体重{weight}，{weight}在{days}天里没变。')).toBe(
      '体重 60.4 kg，60.4 kg 在 7 天里没变。',
    )
    expect(en('{sets} sets over {days} logged days, {days} training days')).toBe(
      '72 sets over 7 logged days, 7 training days',
    )
    // As in the run of four weeks on 2026-12-28.
    expect(en('protein met on {days} of the days you trained, {days} of your logged days')).toBe(
      'protein met on 7 of the days you trained, 7 of your logged days',
    )
    expect(en('{days} of the week')).toBe('7 days of the week')
    expect(zh('体重{weight}公斤，{weight} kg。')).toBe('体重 60.4 公斤，60.4 kg。')
    const once = {
      workouts: { value: 1, unit: 'workouts' as const },
      days: { value: 1, unit: 'days' as const },
    }
    expect(
      fillFacts('{workouts} workouts on {days} training days, {days} logged day', once, 'en'),
    ).toBe('1 workout on 1 training day, 1 logged day')
    expect(en('{weight} kg after {workouts}, {sets} set a record')).toBe(
      '60.4 kg after 4 workouts, 72 sets set a record',
    )
  })

  it('gives null for a reference the snapshot does not have', () => {
    expect(fillFacts('{weeks_flat} and {best_e1rm}', facts, 'en')).toBeNull()
  })
})

describe('referenceIssues', () => {
  it('accepts text whose numbers are all references', () => {
    expect(referenceIssues('胸每周只有 {sets_week_chest}，先加量。', facts)).toEqual([])
  })

  it('names unknown references, stray braces and written numbers', () => {
    expect(referenceIssues('{best_e1rm} for 3 weeks {', facts)).toEqual([
      'unknown reference {best_e1rm}',
      'a brace outside a reference',
      'a number written outside a reference',
    ])
  })

  it('makes the reply schema reject a text with an issue', () => {
    const schema = plateauAnalysisReplySchema(facts)
    const ok = { why: 'Flat for {weeks_flat}.', next: 'Add sets.' }
    expect(schema.safeParse({ zh: ok, en: ok }).success).toBe(true)
    const result = schema.safeParse({ zh: ok, en: { ...ok, next: 'Add 2 sets.' } })
    expect(result.error?.issues.map((issue) => issue.path)).toEqual([['en', 'next']])
  })
})
