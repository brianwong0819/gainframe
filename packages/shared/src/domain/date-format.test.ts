import { describe, expect, it } from 'vitest'

import { dateFormat } from './date-format.ts'

describe('dateFormat', () => {
  it('keeps one format per locale and options', () => {
    const day = dateFormat('en', { day: 'numeric', timeZone: 'UTC' })
    expect(dateFormat('en', { day: 'numeric', timeZone: 'UTC' })).toBe(day)
    expect(dateFormat('zh', { day: 'numeric', timeZone: 'UTC' })).not.toBe(day)
    expect(dateFormat('en', { day: 'numeric', timeZone: 'Asia/Kuala_Lumpur' })).not.toBe(day)
  })

  it('throws for an unknown time zone each time', () => {
    const unknown = () => dateFormat('en', { timeZone: 'Nowhere/None' })
    expect(unknown).toThrow(RangeError)
    expect(unknown).toThrow(RangeError)
  })
})
