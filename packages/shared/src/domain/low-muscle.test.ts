import { describe, expect, it } from 'vitest'

import type { MuscleGroup } from '../schemas/exercise.ts'
import { type LocalDate, localDateSchema } from '../schemas/row.ts'
import { lowMuscle } from './low-muscle.ts'

const date = (text: string) => localDateSchema.parse(text)

// Config: a group trained directly in the last 28 days, under 5 sets in each
// of the last two seven-day windows. Today is Friday 4 December, so the
// windows are 28 Nov to 4 Dec and 21 to 27 Nov.
const today = date('2026-12-04')

const muscles = new Map<string, { muscle: MuscleGroup; secondaryMuscles: MuscleGroup[] }>([
  ['bench', { muscle: 'chest', secondaryMuscles: ['triceps', 'shoulders'] }],
  ['fly', { muscle: 'chest', secondaryMuscles: [] }],
  ['row', { muscle: 'back', secondaryMuscles: ['biceps'] }],
  ['squat', { muscle: 'quads', secondaryMuscles: ['glutes'] }],
  ['curl', { muscle: 'biceps', secondaryMuscles: ['forearms'] }],
  ['burpee', { muscle: 'full_body', secondaryMuscles: ['chest'] }],
])

type Session = [LocalDate, Record<string, number>]

function data(sessions: Session[]) {
  const workouts = sessions.map(([localDate], index) => ({
    id: `w${String(index)}`,
    localDate,
    deletedAt: null,
  }))
  const sets = sessions.flatMap(([, counts], index) =>
    Object.entries(counts).flatMap(([exerciseId, count]) =>
      Array.from({ length: count }, () => ({
        workoutId: `w${String(index)}`,
        exerciseId,
        kind: 'working' as const,
        completedAt: '2026-11-20T10:00:00.000Z',
        deletedAt: null,
      })),
    ),
  )
  return { workouts, sets, muscles, today, lighterWeeks: [] }
}

// Squat and row every week; chest trained a month ago only through two weeks
// of bench, then dropped to a couple of sets.
const base: Session[] = [
  [date('2026-11-09'), { bench: 8, squat: 8, row: 8 }],
  [date('2026-11-16'), { fly: 6, squat: 8, row: 8 }],
  [date('2026-11-23'), { squat: 8, row: 8 }],
  [date('2026-11-30'), { squat: 8, row: 8 }],
]

describe('lowMuscle', () => {
  it('is null while a window holds a day of a lighter week, and speaks again after', () => {
    const lighter = (startsOn: string, endsOn: string, deletedAt: string | null = null) =>
      lowMuscle({
        ...data(base),
        lighterWeeks: [{ startsOn: date(startsOn), endsOn: date(endsOn), deletedAt }],
      })
    // The windows cover 21 Nov to 4 Dec.
    expect(lighter('2026-11-15', '2026-11-21')).toBeNull()
    expect(lighter('2026-12-04', '2026-12-10')).toBeNull()
    expect(lighter('2026-11-14', '2026-11-20')).toMatchObject({ muscle: 'chest' })
    expect(lighter('2026-12-05', '2026-12-11')).toMatchObject({ muscle: 'chest' })
    expect(lighter('2026-11-23', '2026-11-29', '2026-11-23T10:00:00.000Z')).not.toBeNull()
  })

  it('names a group trained directly that stayed under 5 sets two weeks running', () => {
    expect(lowMuscle(data(base))).toEqual({
      muscle: 'chest',
      weeklySets: [0, 0],
      exerciseId: 'bench',
    })
  })

  it('counts a secondary muscle at half a set, so 4.5 sets is still low', () => {
    const sessions: Session[] = [
      ...base,
      [date('2026-11-24'), { fly: 4 }],
      [date('2026-12-01'), { fly: 4, burpee: 1 }],
    ]
    expect(lowMuscle(data(sessions))).toEqual({
      muscle: 'chest',
      weeklySets: [4.5, 4],
      exerciseId: 'fly',
    })
  })

  it('stays quiet once either week reaches 5 sets', () => {
    expect(lowMuscle(data([...base, [date('2026-12-03'), { fly: 5 }]]))).toBeNull()
    expect(lowMuscle(data([...base, [date('2026-11-27'), { fly: 5 }]]))).toBeNull()
  })

  it('leaves alone a group never trained directly in the last four weeks', () => {
    // Biceps get 4 sets a week from rows but were never curled.
    const sessions = base.filter(([localDate]) => localDate >= date('2026-11-16'))
    expect(lowMuscle(data(sessions.map(([d, c]) => [d, { ...c, fly: 0 }])))).toBeNull()
    // Bench five weeks ago is outside the 28 days.
    expect(lowMuscle(data([[date('2026-11-06'), { bench: 8 }], ...base.slice(2)]))).toBeNull()
  })

  it('stays quiet after a week off', () => {
    expect(lowMuscle(data(base.slice(0, 3)))).toBeNull()
  })

  it('picks the group with the fewest sets when several are low', () => {
    const sessions: Session[] = [
      [date('2026-11-10'), { curl: 6 }],
      ...base,
      [date('2026-11-24'), { bench: 2 }],
    ]
    // Chest 2 + 0, biceps 4 + 4 from rows: chest is further behind.
    expect(lowMuscle(data(sessions))).toEqual({
      muscle: 'chest',
      weeklySets: [0, 2],
      exerciseId: 'bench',
    })
  })
})
