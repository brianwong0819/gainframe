import { describe, expect, it } from 'vitest'

import { nextUpdatedAt } from './updated-at'

describe('nextUpdatedAt', () => {
  it('uses the current time when it is later than the stored value', () => {
    expect(nextUpdatedAt('2026-11-08T10:00:00.000Z', new Date('2026-11-08T10:00:05.000Z'))).toBe(
      '2026-11-08T10:00:05.000Z',
    )
  })

  it('adds one millisecond when the current time is not later', () => {
    expect(nextUpdatedAt('2026-11-08T10:00:00.000Z', new Date('2026-11-08T10:00:00.000Z'))).toBe(
      '2026-11-08T10:00:00.001Z',
    )
  })
})
