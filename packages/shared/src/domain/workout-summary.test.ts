import { describe, expect, it } from 'vitest'

import { localDateSchema } from '../schemas/row.ts'
import type { Workout, WorkoutExercise, WorkoutSet } from '../schemas/workout.ts'
import { estimateOneRepMax, type LoadRules, type RecordKind } from './workout.ts'
import {
  bestSets,
  compareSummaries,
  hasClock,
  lastTrained,
  loggedLaterAt,
  summarizeHistory,
  strengthHistory,
  summarizeWorkout,
  workoutRunning,
} from './workout-summary.ts'

const BENCH = '01960000-0000-7000-8000-000000000001'
const DIP = '01960000-0000-7000-8000-000000000003'
const WORKOUT = '01960000-0000-7000-8000-0000000000a2'
const BENCH_SLOT = '01960000-0000-7000-8000-0000000000c1'
const DIP_SLOT = '01960000-0000-7000-8000-0000000000c2'

const row = {
  userId: null,
  createdAt: '2026-11-05T10:00:00.000Z',
  updatedAt: '2026-11-05T10:00:00.000Z',
  deletedAt: null,
}

const workout: Workout = {
  ...row,
  id: WORKOUT,
  startedAt: '2026-11-05T10:00:00.000Z',
  endedAt: '2026-11-05T11:02:30.000Z',
  planDayId: null,
  localDate: localDateSchema.parse('2026-11-05'),
  note: null,
  restStartedAt: null,
  restEndsAt: null,
}

function slot(id: string, exerciseId: string, position: number): WorkoutExercise {
  return {
    ...row,
    id,
    workoutId: WORKOUT,
    exerciseId,
    position,
    supersetGroup: null,
    note: null,
    repsMin: null,
    repsMax: null,
    restS: null,
    planNote: null,
  }
}

let nextId = 0

function set(fields: Partial<WorkoutSet> & Pick<WorkoutSet, 'weightKg' | 'reps'>): WorkoutSet {
  nextId += 1
  return {
    ...row,
    id: `01960000-0000-7000-8000-${String(nextId).padStart(12, '0')}`,
    workoutExerciseId: BENCH_SLOT,
    workoutId: WORKOUT,
    exerciseId: BENCH,
    position: nextId,
    kind: 'working',
    rpe: null,
    durationS: null,
    distanceM: null,
    level: null,
    energyKcal: null,
    avgHeartRateBpm: null,
    inclinePct: null,
    floors: null,
    completedAt: `2026-11-05T10:${String(nextId % 60).padStart(2, '0')}:00.000Z`,
    ...fields,
  }
}

const load = {
  isBodyweight: (id: string) => id === DIP,
  isCardio: () => false,
  bodyWeightKg: null,
}
const slots = [slot(DIP_SLOT, DIP, 1), slot(BENCH_SLOT, BENCH, 0)]
const history = [
  set({ workoutId: 'earlier', workoutExerciseId: 'earlier', weightKg: 80, reps: 5 }),
  set({
    workoutId: 'earlier',
    workoutExerciseId: 'earlier',
    exerciseId: DIP,
    weightKg: 0,
    reps: 12,
  }),
]

describe('summarizeWorkout', () => {
  const warmup = set({ weightKg: 40, reps: 10, kind: 'warmup' })
  const record = set({ weightKg: 85, reps: 5 })
  const second = set({ weightKg: 85, reps: 4 })
  const planned = set({ weightKg: 85, reps: 5, completedAt: null })
  const dips = set({ workoutExerciseId: DIP_SLOT, exerciseId: DIP, weightKg: 0, reps: 10 })
  const summary = summarizeWorkout({
    workout,
    slots,
    sets: [warmup, record, second, planned, dips],
    history,
    load,
  })

  it('reports the duration in seconds', () => {
    const late = set({ weightKg: 80, reps: 5, completedAt: '2026-11-05T11:00:00.000Z' })
    expect(summarizeWorkout({ workout, slots, sets: [late], history, load }).durationS).toBe(
      62 * 60 + 30,
    )
  })

  it('totals volume without warm-ups and counts completed sets with them', () => {
    expect(summary.volumeKg).toBe(85 * 5 + 85 * 4)
    expect(summary.setsDone).toBe(4)
  })

  it('lists exercises in slot order with their own figures', () => {
    expect(summary.exercises.map(({ slot }) => slot.id)).toEqual([BENCH_SLOT, DIP_SLOT])
    const [bench, dip] = summary.exercises
    expect(bench?.setsDone).toBe(3)
    expect(bench?.sets.map(({ id }) => id)).toEqual([warmup.id, record.id, second.id])
    expect(bench?.topSet?.id).toBe(record.id)
    expect(bench?.record).toEqual({ set: record, kind: 'e1rm' })
    expect(dip?.volumeKg).toBe(0)
    expect(dip?.record).toBeNull()
  })

  it('counts the records', () => {
    expect(summary.recordCount).toBe(1)
  })

  it('has no duration before the workout ends, and leaves out deleted slots', () => {
    const open = summarizeWorkout({
      workout: { ...workout, endedAt: null },
      slots: [slot(BENCH_SLOT, BENCH, 0), { ...slot(DIP_SLOT, DIP, 1), deletedAt: row.createdAt }],
      sets: [record],
      history,
      load,
    })
    expect(open.durationS).toBeNull()
    expect(open.exercises).toHaveLength(1)
  })

  it('ends the duration at the last set when the workout was left open', () => {
    const left = { ...workout, endedAt: '2026-11-06T08:00:00.000Z' }
    const last = set({ weightKg: 80, reps: 5, completedAt: '2026-11-05T10:50:00.000Z' })
    expect(summarizeWorkout({ workout: left, slots, sets: [last], history, load }).durationS).toBe(
      50 * 60,
    )
    // Finished within half an hour of the last set: the finish counts.
    const onTime = { ...workout, endedAt: '2026-11-05T11:15:00.000Z' }
    expect(
      summarizeWorkout({ workout: onTime, slots, sets: [last], history, load }).durationS,
    ).toBe(75 * 60)
  })

  it('has no top set when only warm-ups were done', () => {
    const only = summarizeWorkout({ workout, slots, sets: [warmup], history, load })
    expect(only.exercises[0]?.topSet).toBeNull()
  })
})

describe('summarizeHistory', () => {
  // Three bench press workouts a day apart, each with one 80 kg set of
  // `reps[i]` reps; the second is the only record.
  const day = (n: number) => `2026-11-0${String(n)}T10:00:00.000Z`
  const workouts = [1, 2, 3].map((n) => ({
    ...workout,
    id: `w${String(n)}`,
    startedAt: day(n),
    endedAt: day(n).replace('T10', 'T11'),
  }))
  const reps = [5, 6, 4]
  const sets = workouts.map((other, index) =>
    set({
      workoutId: other.id,
      workoutExerciseId: `s${other.id}`,
      weightKg: 80,
      reps: reps[index] ?? 0,
      completedAt: other.startedAt.replace('T10:00', 'T10:30'),
    }),
  )
  const slotsOf = workouts.map((other) => ({
    ...slot(`s${other.id}`, BENCH, 0),
    workoutId: other.id,
  }))

  it('lists finished workouts newest first, each against the ones before it', () => {
    const entries = summarizeHistory({ workouts, slots: slotsOf, sets, load })
    expect(entries.map(({ workout }) => workout.id)).toEqual(['w3', 'w2', 'w1'])
    expect(entries.map(({ summary }) => summary.recordCount)).toEqual([0, 1, 0])
    expect(entries[0]?.summary.volumeKg).toBe(80 * 4)
  })

  it('leaves out deleted, unfinished and empty workouts', () => {
    const [first, second, third] = workouts
    if (first === undefined || second === undefined || third === undefined) throw new Error()
    const entries = summarizeHistory({
      workouts: [{ ...first, deletedAt: day(4) }, second, { ...third, endedAt: null }],
      slots: slotsOf,
      sets: sets.map((other) =>
        other.workoutId === 'w2' ? { ...other, deletedAt: day(4) } : other,
      ),
      load,
    })
    // w2's only set is deleted, so it has nothing to show.
    expect(entries).toEqual([])
  })
})

// Two years of four workouts a week, with every kind of set and row a real log
// has, against the plain rule: each workout's best set compared with every earlier set.
describe('summarizeHistory on a long log', () => {
  const PLANK = '01960000-0000-7000-8000-000000000004'
  const RUN = '01960000-0000-7000-8000-000000000005'
  const exerciseIds = [BENCH, DIP, PLANK, RUN]
  const rules: LoadRules = {
    isBodyweight: (id) => id === DIP || id === PLANK,
    isCardio: (id) => id === RUN,
    bodyWeightKg: null,
  }
  const kinds = ['working', 'warmup', 'working', 'failure', 'working', 'drop'] as const
  // Repeatable numbers from 0 to `below` - 1 (a linear congruential generator).
  let seed = 7
  const pick = (below: number) => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31
    return Math.floor((seed / 2 ** 31) * below)
  }
  const at = (index: number, minutes: number) =>
    new Date(Date.UTC(2024, 10, 1, 10, minutes) + index * 42 * 60 * 60 * 1000).toISOString()

  const log = Array.from({ length: 416 }, (_, index) => {
    const id = `long-${String(index)}`
    const own: Workout = {
      ...workout,
      id,
      startedAt: at(index, 0),
      endedAt: pick(25) === 0 ? null : at(index, 60),
      deletedAt: pick(25) === 0 ? at(index, 90) : null,
      localDate: localDateSchema.parse(at(index, 0).slice(0, 10)),
    }
    const slots = exerciseIds.map((exerciseId, position) => ({
      ...slot(`${id}-${String(position)}`, exerciseId, position),
      workoutId: id,
    }))
    const sets = Array.from({ length: 16 }, (_, done) => {
      const own = slots[done % slots.length]
      if (own === undefined) throw new Error()
      const timed = own.exerciseId === PLANK || own.exerciseId === RUN
      return set({
        workoutId: id,
        workoutExerciseId: own.id,
        exerciseId: own.exerciseId,
        kind: kinds[pick(kinds.length)] ?? 'working',
        weightKg: own.exerciseId === RUN ? 0 : pick(8) * 2.5 + Math.floor(index / 40) * 2.5,
        reps: timed ? 0 : 1 + pick(15),
        durationS: timed ? 30 + pick(90) + index : null,
        completedAt: pick(20) === 0 ? null : at(index, 59 - done * 3),
        deletedAt: pick(20) === 0 ? at(index, 90) : null,
      })
    })
    return { workout: own, slots, sets }
  })

  const kindOf = (set: WorkoutSet): RecordKind => {
    if (set.durationS !== null) return 'hold'
    return rules.isBodyweight(set.exerciseId) ? 'reps' : 'e1rm'
  }
  const valueOf = (set: WorkoutSet) =>
    ({
      hold: set.durationS ?? 0,
      reps: set.reps,
      e1rm: estimateOneRepMax(set.weightKg, set.reps) ?? 0,
    })[kindOf(set)]

  it('finds the same records as comparing each workout with every earlier set', () => {
    const expected = new Map<string, [RecordKind, number]>()
    const before: WorkoutSet[] = []
    for (const { workout: own, sets } of log) {
      if (own.deletedAt !== null) continue
      const counted = sets.filter(
        (current) =>
          current.completedAt !== null &&
          current.deletedAt === null &&
          (current.kind === 'working' || current.kind === 'failure') &&
          current.exerciseId !== RUN &&
          valueOf(current) > 0,
      )
      for (const exerciseId of exerciseIds) {
        const same = (all: WorkoutSet[]) =>
          all.filter((each) => each.exerciseId === exerciseId).map(valueOf)
        const best = Math.max(...same(counted))
        const earlier = same(before)
        const example = counted.find((each) => each.exerciseId === exerciseId)
        if (example === undefined || earlier.length === 0 || best <= Math.max(...earlier)) continue
        if (own.endedAt !== null) expected.set(`${own.id} ${exerciseId}`, [kindOf(example), best])
      }
      before.push(...counted)
    }

    const entries = summarizeHistory({
      workouts: log.map((each) => each.workout),
      slots: log.flatMap(({ slots }) => slots),
      sets: log.flatMap(({ sets }) => sets),
      load: rules,
    })
    const found = entries.flatMap(({ summary }) =>
      summary.exercises.flatMap(({ record }) => (record === null ? [] : [record])),
    )
    expect(
      new Map(
        found.map(({ set, kind }) => [`${set.workoutId} ${set.exerciseId}`, [kind, valueOf(set)]]),
      ),
    ).toEqual(expected)
    expect(new Set([...expected.values()].map(([kind]) => kind))).toEqual(
      new Set(['e1rm', 'reps', 'hold']),
    )
    expect(entries.length).toBeGreaterThan(350)
  })
})

describe('compareSummaries', () => {
  const summarize = (sets: WorkoutSet[]) =>
    summarizeWorkout({ workout, slots, sets, history: [], load })
  const earlier = summarize([
    set({ weightKg: 80, reps: 5 }),
    set({ workoutExerciseId: DIP_SLOT, exerciseId: DIP, weightKg: 0, reps: 10 }),
  ])

  it('reports the change in volume as a fraction of the earlier volume', () => {
    const current = summarize([set({ weightKg: 100, reps: 5 })])
    expect(compareSummaries(current, earlier).volumeChange).toBeCloseTo(0.25)
    const lighter = summarize([set({ weightKg: 60, reps: 5 })])
    expect(compareSummaries(lighter, earlier).volumeChange).toBeCloseTo(-0.25)
  })

  it('has no volume change against a workout without volume', () => {
    const warmups = summarize([set({ weightKg: 40, reps: 10, kind: 'warmup' })])
    expect(compareSummaries(earlier, warmups).volumeChange).toBeNull()
  })

  it('compares top sets only for exercises both workouts did', () => {
    const current = summarize([set({ weightKg: 82.5, reps: 5 })])
    expect([...compareSummaries(current, earlier).topWeightDeltaKg]).toEqual([[BENCH_SLOT, 2.5]])
    expect(compareSummaries(earlier, current).topWeightDeltaKg.has(DIP_SLOT)).toBe(false)
  })

  it('compares the reps of top sets at the same weight', () => {
    const current = summarize([
      set({ weightKg: 80, reps: 7 }),
      set({ workoutExerciseId: DIP_SLOT, exerciseId: DIP, weightKg: 5, reps: 12 }),
    ])
    expect([...compareSummaries(current, earlier).topRepsDelta]).toEqual([[BENCH_SLOT, 2]])
  })

  describe('with an exercise in two slots', () => {
    const LATER_SLOT = '01960000-0000-7000-8000-0000000000c3'
    const twoSlots = (weights: readonly [number, number]) =>
      summarizeWorkout({
        workout,
        slots: [slot(BENCH_SLOT, BENCH, 0), slot(LATER_SLOT, BENCH, 1)],
        sets: [
          set({ weightKg: weights[0], reps: 5 }),
          set({ workoutExerciseId: LATER_SLOT, weightKg: weights[1], reps: 5 }),
        ],
        history: [],
        load,
      })

    it('compares slot by slot when both workouts have both', () => {
      const { topWeightDeltaKg } = compareSummaries(twoSlots([62.5, 45]), twoSlots([60, 45]))
      expect([...topWeightDeltaKg]).toEqual([
        [BENCH_SLOT, 2.5],
        [LATER_SLOT, 0],
      ])
    })

    it('compares only the heaviest slots when one workout has one', () => {
      const { topWeightDeltaKg } = compareSummaries(twoSlots([45, 82.5]), earlier)
      expect([...topWeightDeltaKg]).toEqual([[LATER_SLOT, 2.5]])
    })
  })
})

describe('bestSets', () => {
  it('keeps the heaviest set of each exercise, most reps first at that weight', () => {
    const best = bestSets([
      set({ id: 'a', weightKg: 80, reps: 5 }),
      set({ id: 'b', weightKg: 85, reps: 3 }),
      set({ id: 'c', weightKg: 85, reps: 5 }),
      set({ id: 'd', workoutExerciseId: DIP_SLOT, exerciseId: DIP, weightKg: 0, reps: 12 }),
    ])
    expect(best.get(BENCH)?.id).toBe('c')
    expect(best.get(DIP)?.id).toBe('d')
  })

  it('picks a timed set by load, then time, then distance', () => {
    const best = bestSets([
      set({ id: 'a', weightKg: 10, reps: 0, durationS: 30 }),
      set({ id: 'b', weightKg: 10, reps: 0, durationS: 45 }),
      set({ id: 'c', weightKg: 0, reps: 0, durationS: 90 }),
      set({ id: 'd', exerciseId: DIP, weightKg: 0, reps: 0, durationS: 1200, distanceM: 2000 }),
      set({ id: 'e', exerciseId: DIP, weightKg: 0, reps: 0, durationS: 1200, distanceM: 2400 }),
    ])
    expect(best.get(BENCH)?.id).toBe('b')
    expect(best.get(DIP)?.id).toBe('e')
  })

  it('has no entry for an exercise with only warm-ups', () => {
    expect(bestSets([set({ weightKg: 40, reps: 10, kind: 'warmup' })]).has(BENCH)).toBe(false)
  })
})

describe('lastTrained', () => {
  it('gives the latest set of each exercise, whatever the order of the sets', () => {
    const last = lastTrained([
      set({ id: 'a', weightKg: 60, reps: 8, completedAt: '2026-11-05T10:10:00.000Z' }),
      set({ id: 'b', weightKg: 60, reps: 8, completedAt: '2026-11-12T10:10:00.000Z' }),
      set({ id: 'c', weightKg: 60, reps: 8, completedAt: '2026-11-08T10:10:00.000Z' }),
      set({
        id: 'd',
        exerciseId: DIP,
        weightKg: 0,
        reps: 8,
        completedAt: '2026-11-08T10:20:00.000Z',
      }),
    ])
    expect([...last]).toEqual([
      [BENCH, '2026-11-12T10:10:00.000Z'],
      [DIP, '2026-11-08T10:20:00.000Z'],
    ])
  })

  it('leaves out warm-ups and sets not done', () => {
    const last = lastTrained([
      set({
        id: 'a',
        weightKg: 60,
        reps: 8,
        kind: 'warmup',
        completedAt: '2026-11-05T10:10:00.000Z',
      }),
      set({ id: 'b', exerciseId: DIP, weightKg: 0, reps: 8, completedAt: null }),
    ])
    expect(last.size).toBe(0)
  })
})

describe('strengthHistory', () => {
  function on(id: string, day: number, fields: Partial<Workout> = {}): Workout {
    const date = `2026-11-${String(day).padStart(2, '0')}`
    return {
      ...workout,
      id,
      startedAt: `${date}T10:00:00.000Z`,
      endedAt: `${date}T11:00:00.000Z`,
      localDate: localDateSchema.parse(date),
      ...fields,
    }
  }
  const workouts = [on('w3', 9), on('w1', 2), on('w2', 5)]
  const sets = [
    set({ id: 'a', workoutId: 'w1', weightKg: 60, reps: 8 }),
    set({ id: 'b', workoutId: 'w1', weightKg: 65, reps: 5 }),
    set({ id: 'c', workoutId: 'w2', weightKg: 62.5, reps: 8 }),
    set({ id: 'd', workoutId: 'w2', weightKg: 70, reps: 3, kind: 'warmup' }),
    set({ id: 'e', workoutId: 'w3', weightKg: 62.5, reps: 7 }),
  ]

  it('takes each workout’s best set by estimated 1RM, oldest first, and marks records', () => {
    const points = strengthHistory({ exerciseId: BENCH, workouts, sets, measure: 'e1rm' })
    expect(points.map(({ workoutId, set: { id }, record }) => [workoutId, id, record])).toEqual([
      ['w1', 'a', false],
      ['w2', 'c', true],
      ['w3', 'e', false],
    ])
    expect(points[0]?.value).toBeCloseTo(76)
    expect(points[0]?.localDate).toBe('2026-11-02')
  })

  it('takes the heaviest set by weight, ignoring warm-ups, with the records of the 1RM', () => {
    const points = strengthHistory({ exerciseId: BENCH, workouts, sets, measure: 'heaviest' })
    expect(points.map(({ set: { id }, value, record }) => [id, value, record])).toEqual([
      ['b', 65, false],
      ['c', 62.5, true],
      ['e', 62.5, false],
    ])
  })

  it('counts the most reps for a bodyweight exercise, heavier first among equal reps', () => {
    const dips = [
      set({ id: 'p', workoutId: 'w1', exerciseId: DIP, weightKg: 0, reps: 10 }),
      set({ id: 'q', workoutId: 'w2', exerciseId: DIP, weightKg: 0, reps: 12 }),
      set({ id: 'r', workoutId: 'w2', exerciseId: DIP, weightKg: 5, reps: 12 }),
      set({ id: 's', workoutId: 'w3', exerciseId: DIP, weightKg: 0, reps: 15 }),
    ]
    const points = strengthHistory({ exerciseId: DIP, workouts, sets: dips, measure: 'reps' })
    expect(points.map(({ set: { id }, value, record }) => [id, value, record])).toEqual([
      ['p', 10, false],
      ['r', 12, true],
      ['s', 15, true],
    ])
  })

  it('gives an exercise done once a single point that is not a record', () => {
    const points = strengthHistory({
      exerciseId: BENCH,
      workouts,
      sets: sets.filter(({ workoutId }) => workoutId === 'w1'),
      measure: 'e1rm',
    })
    expect(points).toHaveLength(1)
    expect(points[0]?.record).toBe(false)
  })

  it('skips deleted workouts and sets, unfinished sets and sets the measure cannot use', () => {
    const points = strengthHistory({
      exerciseId: BENCH,
      workouts: [on('w1', 2), on('w2', 5, { deletedAt: '2026-11-06T00:00:00.000Z' }), on('w3', 9)],
      sets: [
        set({ workoutId: 'w1', weightKg: 40, reps: 20 }),
        set({ workoutId: 'w2', weightKg: 60, reps: 5 }),
        set({ workoutId: 'w3', weightKg: 60, reps: 5, completedAt: null }),
        set({ workoutId: 'w3', weightKg: 60, reps: 5, deletedAt: '2026-11-09T10:30:00.000Z' }),
        set({ workoutId: 'w3', weightKg: 60, reps: 0 }),
      ],
      measure: 'e1rm',
    })
    expect(points).toEqual([])
  })

  it('counts a workout still in progress with the sets done so far', () => {
    const points = strengthHistory({
      exerciseId: BENCH,
      workouts: [on('w1', 2), on('w3', 9, { endedAt: null })],
      sets: sets.filter(({ workoutId }) => workoutId !== 'w2'),
      measure: 'heaviest',
    })
    expect(points.map(({ workoutId }) => workoutId)).toEqual(['w1', 'w3'])
  })
})

describe('workoutRunning', () => {
  const open = { startedAt: '2026-12-04T10:00:00.000Z', endedAt: null }

  it('runs until 30 minutes after the last completed set', () => {
    const sets = ['2026-12-04T10:20:00.000Z', '2026-12-04T10:40:00.000Z']
    expect(workoutRunning(open, sets, '2026-12-04T11:09:00.000Z')).toBe(true)
    expect(workoutRunning(open, sets, '2026-12-04T11:10:00.000Z')).toBe(false)
  })

  it('counts from the start before the first set', () => {
    expect(workoutRunning(open, [], '2026-12-04T10:29:00.000Z')).toBe(true)
    expect(workoutRunning(open, [], '2026-12-04T10:31:00.000Z')).toBe(false)
  })

  it('never runs once finished', () => {
    const finished = { ...open, endedAt: '2026-12-04T10:45:00.000Z' }
    expect(workoutRunning(finished, [], '2026-12-04T10:46:00.000Z')).toBe(false)
  })
})

describe('loggedLaterAt', () => {
  const done = (slotId: string, completedAt: string | null) =>
    set({ workoutExerciseId: slotId, weightKg: 80, reps: 5, completedAt })
  const sets = [
    done(BENCH_SLOT, '2026-11-05T10:05:00.000Z'),
    done(BENCH_SLOT, '2026-11-05T10:08:00.000Z'),
    done(DIP_SLOT, '2026-11-05T10:20:00.000Z'),
  ]

  it('takes the time of the last set of the exercise', () => {
    const added = done(BENCH_SLOT, null)
    expect(loggedLaterAt(workout, [...sets, added], added)).toBe('2026-11-05T10:08:00.000Z')
  })

  it('takes the time of the last set of the workout for an exercise without one', () => {
    const added = done('01960000-0000-7000-8000-0000000000c9', null)
    expect(loggedLaterAt(workout, [...sets, added], added)).toBe('2026-11-05T10:20:00.000Z')
  })

  it('takes the start of a workout without a set', () => {
    const added = done(BENCH_SLOT, null)
    expect(loggedLaterAt(workout, [added], added)).toBe(workout.startedAt)
  })
})

describe('hasClock', () => {
  const later = { ...workout, endedAt: workout.startedAt }

  it('is false for a workout logged afterwards, which then has no length', () => {
    expect([hasClock(workout), hasClock({ ...workout, endedAt: null })]).toEqual([true, true])
    expect(hasClock(later)).toBe(false)
    const summary = summarizeWorkout({
      workout: later,
      slots: [slot(BENCH_SLOT, BENCH, 0)],
      sets: [set({ weightKg: 80, reps: 5, completedAt: later.startedAt })],
      history: [],
      load: { isBodyweight: () => false, isCardio: () => false, bodyWeightKg: null },
    })
    expect(summary).toMatchObject({ durationS: null, setsDone: 1 })
  })
})
