import { dateFormat, type LocalDate } from '@gainframe/shared'

// A stored local date ("2026-11-14") read as that calendar day. Formatting in
// UTC keeps the device's time zone from moving it to the day before.
const asDay = (date: LocalDate) => new Date(`${date}T00:00:00Z`)

// "Sat, Nov 14" in English; month, day and weekday in Chinese.
export function formatDay(date: LocalDate, locale: string): string {
  return dateFormat(locale, {
    month: 'short',
    day: 'numeric',
    weekday: 'short',
    timeZone: 'UTC',
  }).format(asDay(date))
}

// "Nov 2026", the heading of a month in history.
export function formatMonth(date: LocalDate, locale: string): string {
  return dateFormat(locale, {
    year: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(asDay(date))
}

// How each language writes a time of day: "18:30", or "6:30 PM" in English.
const timeOptions = (locale: string): Intl.DateTimeFormatOptions => ({
  hour: locale === 'en' ? 'numeric' : '2-digit',
  minute: '2-digit',
})

// When a workout started, on the device's clock. The format is made anew each
// time, since a kept one would stay in the time zone the app was opened in.
export function formatTime(instant: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, timeOptions(locale)).format(new Date(instant))
}

// A time of day that belongs to no date, such as a usual start.
export function formatTimeOfDay(hour: number, minute: number, locale: string): string {
  return dateFormat(locale, { ...timeOptions(locale), timeZone: 'UTC' }).format(
    Date.UTC(2026, 0, 5, hour, minute),
  )
}

// An hour on a time axis, 0 to 24: "6 AM" in English, "6:00" in Chinese, where
// the end of the day stays "24:00".
export function formatHourTick(hour: number, locale: string): string {
  if (locale !== 'en') return `${String(hour)}:00`
  return dateFormat(locale, { hour: 'numeric', timeZone: 'UTC' }).format(
    Date.UTC(2026, 0, 5, hour % 24),
  )
}

// A weekday for a column of days: one letter when narrow ("M"), else in full.
export function formatWeekday(date: LocalDate, locale: string, width: 'narrow' | 'long'): string {
  return dateFormat(locale, { weekday: width, timeZone: 'UTC' }).format(asDay(date))
}

// "Nov 17": month and day, for a chart axis or a span of days.
export function formatShortDay(date: LocalDate, locale: string): string {
  return dateFormat(locale, {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(asDay(date))
}
