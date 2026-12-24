import { describe, expect, it } from 'vitest'

import { localDateSchema } from '../schemas/row.ts'
import { dismissedThisWeek, suggestsPlateau } from './dismissal.ts'

const date = (text: string) => localDateSchema.parse(text)
const dismissal = (localDate: string, deletedAt: string | null = null) => ({
  localDate: date(localDate),
  deletedAt,
})

// Friday 4 December 2026; its week runs from Monday 30 November to Sunday 6 December.
const today = date('2026-12-04')

describe('dismissedThisWeek', () => {
  it('hides the card for the rest of the week it was put away in', () => {
    expect(dismissedThisWeek([dismissal('2026-11-30')], today)).toBe(true)
    expect(dismissedThisWeek([dismissal('2026-12-04')], date('2026-12-06'))).toBe(true)
  })

  it('shows it again from the next Monday', () => {
    expect(dismissedThisWeek([dismissal('2026-11-29')], today)).toBe(false)
    expect(dismissedThisWeek([dismissal('2026-12-04')], date('2026-12-07'))).toBe(false)
  })

  it('ignores a deleted dismissal and an empty list', () => {
    expect(dismissedThisWeek([dismissal('2026-12-01', '2026-12-02T00:00:00.000Z')], today)).toBe(
      false,
    )
    expect(dismissedThisWeek([], today)).toBe(false)
  })
})

describe('suggestsPlateau', () => {
  const bench = { id: 'bench', muscle: 'chest' as const }
  const plateau = { flatSince: date('2026-11-04') }
  const putAway = (localDate: string, exerciseId = 'bench', deletedAt: string | null = null) => ({
    ...dismissal(localDate, deletedAt),
    card: 'plateau' as const,
    exerciseId,
  })
  const suggests = (input: Partial<Parameters<typeof suggestsPlateau>[0]>) =>
    suggestsPlateau({ exercise: bench, plateau, lowMuscle: null, dismissals: [], ...input })

  it('suggests a stalled lift until it is put away', () => {
    expect(suggests({})).toBe(true)
    expect(suggests({ dismissals: [putAway('2026-12-01')] })).toBe(false)
  })

  it('suggests it again at its next plateau', () => {
    const dismissals = [putAway('2026-12-01')]
    expect(suggests({ dismissals, plateau: { flatSince: date('2026-12-09') } })).toBe(true)
    // Put away in the morning, a new best the same evening.
    expect(suggests({ dismissals, plateau: { flatSince: date('2026-12-01') } })).toBe(true)
  })

  it("ignores another lift's, another card's and a deleted dismissal", () => {
    const dismissals = [
      putAway('2026-12-01', 'squat'),
      putAway('2026-12-01', 'bench', '2026-12-02T00:00:00.000Z'),
      { ...dismissal('2026-12-01'), card: 'lowMuscle' as const, exerciseId: null },
    ]
    expect(suggests({ dismissals })).toBe(true)
  })

  it('leaves a lift to the low-volume card when that names its muscle', () => {
    expect(suggests({ lowMuscle: 'chest' })).toBe(false)
    expect(suggests({ lowMuscle: 'back' })).toBe(true)
  })
})
