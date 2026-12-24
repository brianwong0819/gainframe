import type { ExerciseSummary, MuscleGroup } from '@gainframe/shared'
import { describe, expect, it } from 'vitest'

import { mainMuscles } from './card-lines'

function exercise(exerciseId: string, setsDone: number): ExerciseSummary {
  const slot = {
    id: `slot-${exerciseId}`,
    userId: null,
    createdAt: '2026-11-15T10:00:00.000Z',
    updatedAt: '2026-11-15T10:00:00.000Z',
    deletedAt: null,
    workoutId: 'workout',
    exerciseId,
    position: 0,
    supersetGroup: null,
    note: null,
    repsMin: null,
    repsMax: null,
    restS: null,
    planNote: null,
  }
  return { slot, sets: [], setsDone, volumeKg: 0, topSet: null, record: null }
}

describe('main muscles of a history card', () => {
  const muscles = new Map<string, MuscleGroup>([
    ['bench', 'chest'],
    ['fly', 'chest'],
    ['curl', 'biceps'],
    ['row', 'back'],
  ])
  const muscleOf = (id: string) => muscles.get(id) ?? null

  it('ranks muscles by sets and skips unknown exercises', () => {
    const exercises = [
      exercise('bench', 3),
      exercise('row', 4),
      exercise('fly', 2),
      exercise('curl', 1),
      exercise('missing', 9),
    ]
    expect(mainMuscles(exercises, muscleOf, 2)).toEqual(['chest', 'back'])
  })

  it('adds up the slots of one exercise and leaves out an exercise with no sets', () => {
    const exercises = [
      exercise('row', 3),
      exercise('bench', 2),
      exercise('bench', 2),
      exercise('curl', 0),
    ]
    expect(mainMuscles(exercises, muscleOf, 3)).toEqual(['chest', 'back'])
  })
})
