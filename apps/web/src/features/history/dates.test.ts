import { localDateSchema } from '@gainframe/shared'
import { describe, expect, it } from 'vitest'

import { formatDay, formatHourTick, formatMonth, formatTime, formatTimeOfDay } from './dates'

// Vitest runs in America/Los_Angeles, where midnight UTC is still the day before.
const day = localDateSchema.parse('2026-11-14')

describe('history dates', () => {
  it('formats the stored day, not the day before in a zone west of UTC', () => {
    expect(formatDay(day, 'en')).toBe('Sat, Nov 14')
    expect(formatDay(day, 'zh')).toBe('11月14日周六')
  })

  it('labels the hours of a time axis in the language', () => {
    expect([0, 6, 12, 18, 24].map((hour) => formatHourTick(hour, 'en'))).toEqual([
      '12 AM',
      '6 AM',
      '12 PM',
      '6 PM',
      '12 AM',
    ])
    expect(formatHourTick(24, 'zh')).toBe('24:00')
  })

  it('names the month', () => {
    expect(formatMonth(day, 'en')).toBe('Nov 2026')
    expect(formatMonth(day, 'zh')).toBe('2026年11月')
  })

  it('writes the hour as each language does', () => {
    // 07:05 in Los Angeles.
    const instant = '2026-11-14T15:05:00.000Z'
    expect(formatTime(instant, 'en')).toBe('7:05 AM')
    expect(formatTime(instant, 'zh')).toBe('07:05')
  })

  it('writes a time of day without a date the same way, in any time zone', () => {
    expect(formatTimeOfDay(19, 0, 'en')).toBe('7:00 PM')
    expect(formatTimeOfDay(19, 0, 'zh')).toBe('19:00')
    expect(formatTimeOfDay(7, 5, 'zh')).toBe('07:05')
  })
})
