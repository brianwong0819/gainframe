import { describe, expect, it } from 'vitest'

import { localDateSchema } from '../schemas/row.ts'
import { dismissedThisWeek } from './dismissal.ts'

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
