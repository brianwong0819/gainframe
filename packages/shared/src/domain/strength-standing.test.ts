import { describe, expect, it } from 'vitest'

import { builtInId } from '../built-in-exercises.ts'
import { localDateSchema } from '../schemas/row.ts'
import type { Workout, WorkoutSet } from '../schemas/workout.ts'
import { strengthNorms } from '../strength-norms.ts'
import {
  liftPercentile,
  nextPlace,
  raisedStanding,
  standingExerciseIds,
  type StandingInput,
  standingLift,
  standingHistory,
  strengthStanding,
} from './strength-standing.ts'

const date = (text: string) => localDateSchema.parse(text)
const today = date('2026-12-22')
const BENCH = builtInId(1)

const adults = strengthNorms.cells.male.bench.find(({ from }) => from === 18)
const band = (toKg: number | null) => {
  const found = adults?.bands.find((candidate) => candidate.toKg === toKg)
  if (found === undefined) throw new Error('No such band')
  return found
}

describe('standingLift', () => {
  it('maps both deadlift stances and no variation of a lift', () => {
    expect([1, 11, 43, 130].map((n) => standingLift(builtInId(n)))).toEqual([
      'bench',
      'deadlift',
      'squat',
      'deadlift',
    ])
    expect(standingLift(builtInId(2))).toBeNull()
  })

  it('lists the exercises with norms in the order of a meet', () => {
    expect(standingExerciseIds.map(standingLift)).toEqual([
      'squat',
      'bench',
      'deadlift',
      'deadlift',
    ])
  })
})

describe('liftPercentile', () => {
  const at = (bodyWeightKg: number, times: number, age = 25) =>
    liftPercentile({
      lift: 'bench',
      sex: 'male',
      age,
      bodyWeightKg,
      e1rmKg: (bodyWeightKg * times) / 100,
    })

  it('reads a breakpoint as its percentile and a value between two as the share of the way', () => {
    const [, p10 = 0, p20 = 0] = band(74).pct
    expect(at(70, p10)?.percentile).toBeCloseTo(10)
    expect(at(70, (p10 + p20) / 2)?.percentile).toBeCloseTo(15)
  })

  it('names the next percentile up and what reaches it', () => {
    const [p5 = 0, p10 = 0] = band(74).pct
    expect(at(70, p5 - 10)?.next).toEqual({ percentile: 5, e1rmKg: (p5 / 100) * 70 })
    expect(at(70, p5 + 0.1)?.next).toEqual({ percentile: 10, e1rmKg: (p10 / 100) * 70 })
    expect(at(70, 400)?.next).toBeNull()
  })

  it('puts a body weight on an edge in the lighter band', () => {
    expect(at(74, 120)?.group).toMatchObject({ overKg: 66, toKg: 74, lifters: band(74).lifters })
    expect(at(74.1, 120)?.group).toMatchObject({ overKg: 74, toKg: 83 })
  })

  it('leaves the lightest and the heaviest band open', () => {
    expect(at(45, 120)?.group).toMatchObject({ overKg: null, toKg: 53 })
    expect(at(150, 120)?.group).toMatchObject({ overKg: 120, toKg: null })
  })

  it('never names a percentile past the ends of the table', () => {
    const { pct } = band(74)
    const [first = 0, last = 0] = [pct.at(0), pct.at(-1)]
    expect(at(70, first + 0.01)).toMatchObject({ beyond: null })
    expect(at(70, first - 1)).toMatchObject({ percentile: 5, beyond: 'below' })
    expect(at(70, last - 0.01)).toMatchObject({ beyond: null })
    expect(at(70, last + 1)).toMatchObject({ percentile: 95, beyond: 'above' })
  })

  it('names the wider band where small ones were merged', () => {
    const oldest = strengthNorms.cells.male.bench.at(-1)
    const lightest = oldest?.bands[0]
    expect(lightest?.toKg).toBeGreaterThan(53)
    expect(at(50, 100, oldest?.from)?.group).toMatchObject({
      overKg: null,
      toKg: lightest?.toKg,
      lifters: lightest?.lifters,
    })
  })

  it('is null for an age outside the table', () => {
    expect(at(70, 100, 13)).toBeNull()
    expect(at(70, 100, 76)).toBeNull()
  })
})

describe('nextPlace', () => {
  const place = (e1rmKg: number, unit: 'kg' | 'lb' = 'kg') => {
    const found = liftPercentile({
      lift: 'bench',
      sex: 'male',
      age: 25,
      bodyWeightKg: 70.3,
      e1rmKg,
    })
    return nextPlace(found?.next ?? null, e1rmKg, unit)
  }
  const [p5 = 0, p10 = 0] = band(74).pct.map((pct) => (pct / 100) * 70.3)

  it('names the weight that enters the table and how far away it is', () => {
    const next = place(p5 - 20)
    expect(next?.percentile).toBe(5)
    expect(next?.e1rm).toBeCloseTo(Math.ceil(p5 * 10) / 10)
    expect(next?.missing).toBeCloseTo(20, 0)
  })

  it('moves on to the next percentile once a lift is on one', () => {
    // A hair over, as the product above need not be exact.
    expect(place(p5 + 1e-9)?.percentile).toBe(10)
    expect(place(p5 + 0.1)).toMatchObject({ percentile: 10, e1rm: Math.ceil(p10 * 10) / 10 })
  })

  it.each(['kg', 'lb'] as const)('names a weight in %s that is enough, never 0 away', (unit) => {
    for (let short = 0.01; short < 3; short += 0.01) {
      const next = place(p5 - short, unit)
      const reached = (next?.e1rm ?? 0) * (unit === 'lb' ? 0.45359237 : 1)
      expect(reached).toBeGreaterThanOrEqual(p5 - 1e-6)
      expect(next?.missing).toBeGreaterThanOrEqual(0.1)
    }
  })

  it('is null past the top of the table', () => {
    expect(place(400)).toBeNull()
  })
})

describe('strengthStanding', () => {
  const workout = (id: string, day: string): Workout => ({
    userId: null,
    createdAt: `${day}T10:00:00.000Z`,
    updatedAt: `${day}T10:00:00.000Z`,
    deletedAt: null,
    id,
    planDayId: null,
    localDate: date(day),
    startedAt: `${day}T10:00:00.000Z`,
    endedAt: `${day}T11:00:00.000Z`,
    note: null,
    restStartedAt: null,
    restEndsAt: null,
  })
  let nextId = 0
  const set = (workoutId: string, weightKg: number, reps: number): WorkoutSet => {
    nextId += 1
    return {
      userId: null,
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
      deletedAt: null,
      id: `set-${String(nextId)}`,
      workoutExerciseId: 'slot',
      workoutId,
      exerciseId: BENCH,
      position: nextId,
      kind: 'working',
      weightKg,
      reps,
      rpe: null,
      durationS: null,
      distanceM: null,
      level: null,
      energyKcal: null,
      avgHeartRateBpm: null,
      inclinePct: null,
      floors: null,
      completedAt: '2026-12-01T10:30:00.000Z',
    }
  }
  const weighIn = (day: string, weightKg: number) => ({
    localDate: date(day),
    measuredAt: `${day}T00:00:00.000Z`,
    weightKg,
  })
  const input = (fields: Partial<StandingInput>): StandingInput => ({
    exerciseId: BENCH,
    workouts: [workout('a', '2026-12-10')],
    sets: [set('a', 70, 5)],
    profile: { sex: 'male', birthYear: 2001 },
    weighIns: [weighIn('2026-12-20', 70)],
    today,
    ...fields,
  })
  const bestOf = (fields: Partial<StandingInput>) => {
    const standing = strengthStanding(input(fields))
    return standing?.kind === 'standing'
      ? [standing.best.set.weightKg, standing.best.set.reps, standing.fewReps]
      : standing
  }

  it('places the best estimated 1RM among lifters of the same sex, age and body weight', () => {
    expect(strengthStanding(input({}))).toMatchObject({
      kind: 'standing',
      beyond: null,
      bodyWeightKg: 70,
      fewReps: true,
      best: { value: 70 * (1 + 5 / 30) },
      group: { sex: 'male', ageFrom: 18, ageTo: 35, overKg: 66, toKg: 74 },
    })
  })

  it('prefers a set of few reps that comes close to the best of all', () => {
    expect(bestOf({ sets: [set('a', 70, 5), set('a', 62.5, 10)] })).toEqual([70, 5, true])
  })

  it('does not take a tired last set for the best', () => {
    expect(bestOf({ sets: [set('a', 60, 10), set('a', 60, 5)] })).toEqual([60, 10, false])
  })

  it('looks back eight weeks and never ahead', () => {
    const workouts = [
      workout('old', '2026-10-27'),
      workout('in', '2026-10-28'),
      workout('later', '2026-12-23'),
    ]
    const sets = [set('old', 90, 5), set('in', 70, 5), set('later', 100, 5)]
    expect(bestOf({ workouts, sets })).toEqual([70, 5, true])
    expect(strengthStanding(input({ workouts, sets: [set('old', 90, 5)] }))).toBeNull()
  })

  it('counts neither warm-ups nor sets without an estimate', () => {
    expect(
      strengthStanding(input({ sets: [{ ...set('a', 40, 5), kind: 'warmup' }, set('a', 50, 15)] })),
    ).toBeNull()
  })

  it('says what is missing', () => {
    expect(strengthStanding(input({ profile: null, weighIns: [] }))).toEqual({
      kind: 'needs',
      needs: ['sex', 'birthYear', 'bodyWeight'],
    })
    expect(strengthStanding(input({ weighIns: [weighIn('2026-12-08', 70)] }))).toEqual({
      kind: 'needs',
      needs: ['bodyWeight'],
    })
  })

  it('uses the latest weigh-in of the last 14 days', () => {
    const weighIns = [weighIn('2026-12-09', 60), weighIn('2026-12-12', 71)]
    expect(strengthStanding(input({ weighIns }))).toMatchObject({ bodyWeightKg: 71 })
  })

  it('does not compare an age the table leaves out', () => {
    expect(strengthStanding(input({ profile: { sex: 'male', birthYear: 1940 } }))).toEqual({
      kind: 'outsideAges',
    })
  })

  it('has nothing to say about an exercise without norms', () => {
    expect(strengthStanding(input({ exerciseId: builtInId(2) }))).toBeNull()
  })

  describe('raisedStanding', () => {
    const before = workout('before', '2026-12-10')
    const now = workout('now', '2026-12-12')
    const later = workout('later', '2026-12-14')
    // The weight whose set of five is worth `percent` % of 70 kg body weight.
    const five = (percent: number) => ((percent / 100) * 70) / (1 + 5 / 30)
    const [p5 = 0, p10 = 0, p20 = 0] = band(74).pct
    const top = band(74).pct.at(-1) ?? 0
    const raised = (sets: WorkoutSet[], fields: Partial<StandingInput> = {}) =>
      raisedStanding({
        ...input({ weighIns: [weighIn('2026-12-09', 70)], ...fields }),
        workouts: [later, now, before],
        sets,
        workout: now,
      })

    it('is the standing after a workout that passes a percentile of the table', () => {
      const standing = raised([set('before', five(p10 - 1), 5), set('now', five(p10 + 1), 5)])
      expect(standing?.next?.percentile).toBe(20)
      expect(standing?.best.workoutId).toBe('now')
    })

    it('is null for a rise within a step, the same lift again and a lighter day', () => {
      const from = set('before', five(p10 + 1), 5)
      for (const percent of [p20 - 1, p10 + 1, p5 + 1]) {
        expect(raised([from, set('now', five(percent), 5)])).toBeNull()
      }
    })

    it('is null while the lift lies under the table, and not once it enters', () => {
      expect(raised([set('before', five(p5 - 9), 5), set('now', five(p5 - 1), 5)])).toBeNull()
      expect(raised([set('now', five(p5 - 1), 5)])).toBeNull()
      expect(raised([set('before', five(p5 - 9), 5), set('now', five(p5 + 1), 5)])).not.toBeNull()
    })

    it('counts passing the top of the table once', () => {
      const past = set('now', five(top + 5), 5)
      expect(raised([set('before', five(top - 1), 5), past])?.beyond).toBe('above')
      expect(raised([set('before', five(top + 1), 5), past])).toBeNull()
    })

    it('counts a first standing, and nothing lifted later', () => {
      const first = set('now', five(p10 + 1), 5)
      expect(raised([first, set('later', five(top), 5)])?.best.workoutId).toBe('now')
    })

    it('is null while sex, birth year or body weight is missing', () => {
      expect(raised([set('now', five(p10 + 1), 5)], { profile: null })).toBeNull()
    })
  })

  describe('standingHistory', () => {
    const history = (sets: WorkoutSet[], weighIns = [weighIn('2026-11-30', 70)]) =>
      standingHistory({
        ...input({}),
        workouts: [
          workout('a', '2026-12-01'),
          workout('b', '2026-12-05'),
          workout('c', '2026-12-09'),
        ],
        sets,
        weighIns,
      })

    it('gives the standing of each workout day, which holds after a lighter day', () => {
      const points = history([set('a', 70, 5), set('b', 75, 5), set('c', 60, 5)])
      expect(points.map(({ workoutId, record }) => [workoutId, record])).toEqual([
        ['a', false],
        ['b', true],
        ['c', false],
      ])
      expect(points[2]?.value).toBe(points[1]?.value)
      expect(points[2]?.set.weightKg).toBe(60)
    })

    it('uses the weight of the time and leaves out days without one', () => {
      const points = history(
        [set('a', 70, 5), set('b', 70, 5), set('c', 70, 5)],
        [weighIn('2026-12-05', 70), weighIn('2026-12-09', 73)],
      )
      expect(points.map(({ workoutId }) => workoutId)).toEqual(['b', 'c'])
      expect(points[1]?.value).toBeLessThan(points[0]?.value ?? 0)
    })

    it('is empty while every day lies below the table, and not once one is inside', () => {
      expect(history([set('a', 30, 5), set('b', 35, 5)])).toEqual([])
      expect(history([set('a', 30, 5), set('b', 75, 5)]).map(({ beyond }) => beyond)).toEqual([
        'below',
        null,
      ])
    })
  })
})
