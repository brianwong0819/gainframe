import { type LocalDate, localDateSchema } from '../schemas/row.ts'
import { dateFormat } from './date-format.ts'

// The only way code turns an instant into the day it counts for. `timeZone` is an
// IANA name such as `Asia/Kuala_Lumpur`; an unknown name throws a RangeError.
export function toLocalDate(instant: string, timeZone: string): LocalDate {
  const time = Date.parse(instant)
  if (Number.isNaN(time)) {
    throw new RangeError(`Invalid instant: ${instant}`)
  }
  // en-CA formats dates as YYYY-MM-DD; the parts are read explicitly anyway.
  const parts = dateFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(time)
  const part = (type: 'year' | 'month' | 'day') => parts.find((p) => p.type === type)?.value
  return localDateSchema.parse(`${part('year') ?? ''}-${part('month') ?? ''}-${part('day') ?? ''}`)
}

// The clock in `timeZone` at `instant`, from 0 to 24 with fractions for
// minutes: what a server job compares with the device rules' hours.
export function localHour(instant: string, timeZone: string): number {
  const time = Date.parse(instant)
  if (Number.isNaN(time)) {
    throw new RangeError(`Invalid instant: ${instant}`)
  }
  const parts = dateFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(time)
  const part = (type: 'hour' | 'minute') => Number(parts.find((p) => p.type === type)?.value)
  return part('hour') + part('minute') / 60
}

// The zone's offset from UTC at `time`, in milliseconds.
function zoneOffsetMs(time: number, timeZone: string): number {
  const parts = dateFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(time)
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value)
  const asUtc = Date.UTC(
    part('year'),
    part('month') - 1,
    part('day'),
    part('hour'),
    part('minute'),
    part('second'),
  )
  return asUtc - Math.floor(time / 1000) * 1000
}

// The instant when the clock in `timeZone` reads `hour` o'clock on `day`: the
// reverse of toLocalDate and localHour. The offset is read twice, so a day
// whose offset changes before that hour still lands on the hour.
export function instantAt(day: LocalDate, hour: number, timeZone: string): string {
  const [year, month, date] = localDateSchema.parse(day).split('-').map(Number)
  const wall = Date.UTC(year ?? 0, (month ?? 1) - 1, date ?? 1, 0, 0) + hour * 3_600_000
  const first = wall - zoneOffsetMs(wall, timeZone)
  return new Date(wall - zoneOffsetMs(first, timeZone)).toISOString()
}
