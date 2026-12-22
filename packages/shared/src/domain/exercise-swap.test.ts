import { describe, expect, it } from 'vitest'

import { BUILT_IN_EXERCISES } from '../built-in-exercises.ts'
import { swapCandidates, type SwapExercise } from './exercise-swap.ts'

function builtIn(nameEn: string): SwapExercise {
  const exercise = BUILT_IN_EXERCISES.find((one) => one.nameEn === nameEn)
  if (exercise === undefined) throw new Error(`No built-in exercise ${nameEn}`)
  return exercise
}

function offered(
  name: string,
  { trained = {}, inWorkout = [] }: { trained?: Record<string, string>; inWorkout?: string[] } = {},
): string[] {
  return swapCandidates({
    exercise: builtIn(name),
    library: BUILT_IN_EXERCISES,
    inWorkout: new Set([name, ...inWorkout].map((one) => builtIn(one).id)),
    lastTrained: new Map(Object.entries(trained).map(([one, at]) => [builtIn(one).id, at])),
  }).map(({ nameEn }) => nameEn)
}

describe('swapCandidates', () => {
  it('offers similar movements, each on other equipment, when nothing was trained', () => {
    expect(offered('Barbell bench press')).toEqual([
      'Dumbbell bench press',
      'Machine chest press',
      'Dip',
    ])
    expect(offered('Back squat')).toEqual(['Leg press', 'Goblet squat', 'Bulgarian split squat'])
  })

  it('puts a trained exercise ahead of an equal one never done', () => {
    const at = '2026-12-01T10:00:00.000Z'
    expect(offered('Barbell bench press', { trained: { 'Machine chest press': at } })[0]).toBe(
      'Machine chest press',
    )
  })

  it('keeps a similar press ahead of a trained fly', () => {
    const trained = { 'Cable fly': '2026-12-01T10:00:00.000Z' }
    expect(offered('Barbell bench press', { trained })[0]).toBe('Dumbbell bench press')
  })

  it('puts the most recently trained of two equal ones first', () => {
    const trained = {
      'Dumbbell bench press': '2026-11-01T10:00:00.000Z',
      'Machine chest press': '2026-12-01T10:00:00.000Z',
    }
    expect(offered('Barbell bench press', { trained }).slice(0, 2)).toEqual([
      'Machine chest press',
      'Dumbbell bench press',
    ])
  })

  it('tells a row from a pulldown by the muscles they share', () => {
    expect(offered('Seated cable row')).toEqual([
      'Barbell row',
      'One-arm dumbbell row',
      'Machine row',
    ])
  })

  it('leaves out exercises already in the workout', () => {
    expect(offered('Barbell bench press', { inWorkout: ['Dumbbell bench press'] })).not.toContain(
      'Dumbbell bench press',
    )
  })

  it('stays with the same kind of logging', () => {
    expect(offered('Plank').toSorted()).toEqual(['Hollow body hold', 'Side plank'])
    expect(offered('Wall sit')).toEqual([])
  })

  it('compares a custom exercise, which has no mechanic, by its muscles', () => {
    const custom: SwapExercise = {
      id: '01960000-0000-7000-8000-0000000000e1',
      muscle: 'chest',
      secondaryMuscles: ['triceps', 'shoulders'],
      equipment: 'machine',
    }
    const [first] = swapCandidates({
      exercise: custom,
      library: BUILT_IN_EXERCISES,
      inWorkout: new Set(),
      lastTrained: new Map(),
    })
    expect(first?.nameEn).toBe('Barbell bench press')
  })
})
