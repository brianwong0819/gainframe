import { describe, expect, it } from 'vitest'

import { localDateSchema } from '../schemas/row.ts'
import {
  currentLighterWeek,
  hasLighterWorkout,
  inLighterWeek,
  type LighterDays,
  lighterReportWeek,
  lighterSets,
  newLighterWeek,
} from './lighter-week.ts'

const date = (text: string) => localDateSchema.parse(text)
const today = date('2026-12-28')

const week = (startsOn: string, endsOn: string, deletedAt: string | null = null): LighterDays => ({
  startsOn: date(startsOn),
  endsOn: date(endsOn),
  deletedAt,
})

describe('newLighterWeek', () => {
  it('covers seven days from today', () => {
    expect(newLighterWeek(today, false)).toEqual({ startsOn: '2026-12-28', endsOn: '2027-01-03' })
  })

  it('starts tomorrow when today already has a workout', () => {
    expect(newLighterWeek(today, true)).toEqual({ startsOn: '2026-12-29', endsOn: '2027-01-04' })
  })
})

describe('inLighterWeek', () => {
  it('holds from the first day to the last, and not for a week taken back', () => {
    const weeks = [week('2026-12-22', '2026-12-28')]
    expect(inLighterWeek(weeks, date('2026-12-21'))).toBe(false)
    expect(inLighterWeek(weeks, date('2026-12-22'))).toBe(true)
    expect(inLighterWeek(weeks, today)).toBe(true)
    expect(inLighterWeek(weeks, date('2026-12-29'))).toBe(false)
    expect(inLighterWeek([week('2026-12-22', '2026-12-28', 'deleted')], today)).toBe(false)
  })
})

describe('currentLighterWeek', () => {
  it('finds the week in progress and the one about to start, and ends by itself', () => {
    const last = week('2026-12-22', '2026-12-28')
    const next = week('2026-12-29', '2027-01-04')
    expect(currentLighterWeek([last], today)).toBe(last)
    expect(currentLighterWeek([next], today)).toBe(next)
    expect(currentLighterWeek([last], date('2026-12-29'))).toBeNull()
  })

  it('takes the one that ends last when two devices each started one', () => {
    const later = week('2026-12-23', '2026-12-29')
    expect(currentLighterWeek([later, week('2026-12-22', '2026-12-28')], today)).toBe(later)
  })
})

describe('lighterReportWeek', () => {
  const monday = date('2026-12-21')
  const done = (day: string) => ({
    localDate: date(day),
    endedAt: `${day}T11:00:00.000Z`,
    deletedAt: null,
  })
  const days = ['2026-12-21', '2026-12-23', '2026-12-25', '2026-12-26'].map(done)

  it('needs at least half of the week’s workouts in the lighter week', () => {
    const lighterFrom = (startsOn: string) =>
      lighterReportWeek([week(startsOn, '2026-12-31')], days, monday)
    expect(lighterFrom('2026-12-24')).toBe(true)
    expect(lighterFrom('2026-12-26')).toBe(false)
  })

  it('counts finished workouts of that week only', () => {
    const weeks = [week('2026-12-24', '2026-12-30')]
    const open = { ...done('2026-12-24'), endedAt: null }
    const deleted = { ...done('2026-12-27'), deletedAt: 'deleted' }
    expect(lighterReportWeek(weeks, [open, deleted, done('2026-12-28')], monday)).toBe(false)
    expect(lighterReportWeek(weeks, [], monday)).toBe(false)
    expect(lighterReportWeek([week('2026-12-24', '2026-12-30', 'deleted')], days, monday)).toBe(
      false,
    )
  })
})

describe('hasLighterWorkout', () => {
  it('needs one finished workout of that week in a lighter week', () => {
    const monday = date('2026-12-21')
    const saturday = { localDate: date('2026-12-26'), endedAt: 'ended', deletedAt: null }
    const from = (startsOn: string, endsOn: string) => [week(startsOn, endsOn)]
    expect(hasLighterWorkout(from('2026-12-26', '2027-01-01'), [saturday], monday)).toBe(true)
    expect(hasLighterWorkout(from('2026-12-27', '2027-01-02'), [saturday], monday)).toBe(false)
    const open = { ...saturday, endedAt: null }
    expect(hasLighterWorkout(from('2026-12-26', '2027-01-01'), [open], monday)).toBe(false)
  })
})

describe('lighterSets', () => {
  it('halves the sets, rounded up, and leaves at least one', () => {
    expect([1, 2, 3, 4, 5].map(lighterSets)).toEqual([1, 1, 2, 2, 3])
  })
})
