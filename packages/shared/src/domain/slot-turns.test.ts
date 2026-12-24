import { describe, expect, it } from 'vitest'

import type { WorkoutExercise, WorkoutSet } from '../schemas/workout.ts'
import { setsOfTurn, slotTurns } from './slot-turns.ts'

const BENCH = 'bench'
const ROW = 'row'
const AT = '2026-11-02T10:00:00.000Z'
const row = { userId: null, createdAt: AT, updatedAt: AT, deletedAt: null }

function slot(id: string, position: number, fields: Partial<WorkoutExercise> = {}) {
  return {
    ...row,
    id,
    workoutId: 'monday',
    exerciseId: BENCH,
    position,
    supersetGroup: null,
    note: null,
    repsMin: null,
    repsMax: null,
    restS: null,
    planNote: null,
    ...fields,
  } satisfies WorkoutExercise
}

// A slot's sets at these weights, the first at position `from`.
function sets(of: WorkoutExercise, weights: readonly number[], from = 0): WorkoutSet[] {
  return weights.map((weightKg, index) => ({
    ...row,
    id: `${of.id}-${String(from + index)}`,
    workoutExerciseId: of.id,
    workoutId: of.workoutId,
    exerciseId: of.exerciseId,
    position: from + index,
    kind: 'working',
    weightKg,
    reps: 8,
    rpe: null,
    durationS: null,
    distanceM: null,
    level: null,
    energyKcal: null,
    avgHeartRateBpm: null,
    inclinePct: null,
    floors: null,
    completedAt: AT,
  }))
}

const heavy = slot('heavy', 0)
const light = slot('light', 2)

describe('slotTurns', () => {
  it('counts the slots of each exercise in the order of the workout', () => {
    const between = slot('row', 1, { exerciseId: ROW })
    const turns = slotTurns([light, between, heavy], [...sets(light, [50]), ...sets(heavy, [80])])
    expect(Object.fromEntries(turns)).toEqual({ heavy: 0, row: 0, light: 1 })
  })

  it('counts a slot without sets, not a deleted one, and each workout on its own', () => {
    const deleted = slot('deleted', 1, { deletedAt: AT })
    const thursday = slot('thursday', 0, { workoutId: 'thursday' })
    const turns = slotTurns([heavy, deleted, light, thursday], [])
    expect(Object.fromEntries(turns)).toEqual({ heavy: 0, light: 1, thursday: 0 })
  })

  it('counts a planned slot removed from the workout, unless one like it took its place', () => {
    const removed = slot('removed', 0, { repsMin: 4, repsMax: 6, deletedAt: AT })
    expect(slotTurns([removed, light], []).get('light')).toBe(1)
    expect(slotTurns([removed, heavy, light], []).get('heavy')).toBe(0)
    expect(slotTurns([removed, heavy, light], []).get('light')).toBe(1)
  })

  it('keeps the later rounds a swap split off in the turn they belong to', () => {
    const later = slot('later', 1)
    const all = [...sets(heavy, [80]), ...sets(later, [80, 75], 1), ...sets(light, [50, 50])]
    const turns = slotTurns([heavy, later, light], all)
    expect(Object.fromEntries(turns)).toEqual({ heavy: 0, later: 0, light: 1 })
  })

  it('does not take a slot whose first set was deleted for a split one', () => {
    const [first, ...rest] = sets(light, [50, 50])
    if (first === undefined) throw new Error('No set')
    const all = [...sets(heavy, [80]), { ...first, deletedAt: AT }, ...rest]
    expect(slotTurns([heavy, light], all).get('light')).toBe(1)
  })
})

describe('setsOfTurn', () => {
  const thursday = slot('only', 0, { workoutId: 'thursday' })
  const slots = [heavy, light, thursday]
  const all = [...sets(heavy, [80, 80]), ...sets(light, [50]), ...sets(thursday, [60])]
  const weights = (turn: number, turns: number) =>
    setsOfTurn({ slots, sets: all, turn, turns }).map(({ weightKg }) => weightKg)

  it('leaves out a workout with fewer turns than today', () => {
    expect(weights(0, 2)).toEqual([80, 80])
    expect(weights(1, 2)).toEqual([50])
    expect(weights(2, 3)).toEqual([])
  })

  it('reads the first turn done in every workout for an exercise trained once today', () => {
    expect(weights(0, 1)).toEqual([80, 80, 60])
    const skipped = [
      ...sets(heavy, [80]).map((set) => ({ ...set, completedAt: null })),
      ...sets(light, [50]),
    ]
    const read = setsOfTurn({ slots, sets: skipped, turn: 0, turns: 1 })
    expect(read.map(({ weightKg }) => weightKg)).toEqual([50])
  })
})
