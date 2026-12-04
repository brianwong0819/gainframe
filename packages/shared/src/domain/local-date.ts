import { type LocalDate, localDateSchema } from '../schemas/row.ts'

// The only way code turns an instant into the day it counts for. `timeZone` is an
// IANA name such as `Asia/Kuala_Lumpur`; an unknown name throws a RangeError.
export function toLocalDate(instant: string, timeZone: string): LocalDate {
  const time = Date.parse(instant)
  if (Number.isNaN(time)) {
    throw new RangeError(`Invalid instant: ${instant}`)
  }
  // en-CA formats dates as YYYY-MM-DD; the parts are read explicitly anyway.
  const parts = new Intl.DateTimeFormat('en-CA', {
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
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(time)
  const part = (type: 'hour' | 'minute') => Number(parts.find((p) => p.type === type)?.value)
  return part('hour') + part('minute') / 60
}
