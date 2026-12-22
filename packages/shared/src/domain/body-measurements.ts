import { domainConfig } from '../config.ts'
import { type BodyMeasurement, type BodySite, bodySiteSchema } from '../schemas/body-measurement.ts'
import type { LocalDate } from '../schemas/row.ts'

type MeasurementRow = Pick<
  BodyMeasurement,
  'id' | 'localDate' | 'measuredAt' | 'site' | 'valueCm' | 'deletedAt'
>

export interface MeasurementPoint {
  // The row behind the point, for deleting it.
  id: string
  localDate: LocalDate
  valueCm: number
  // Against the measurement before; null for the first one.
  changeCm: number | null
}

export interface SiteHistory {
  site: BodySite
  // One point per day, oldest first; never empty.
  points: MeasurementPoint[]
  latest: MeasurementPoint
}

// A difference of two tape readings, without float drift (34.3 - 34 = 0.3).
const difference = (a: number, b: number) => Math.round((a - b) * 10) / 10

// Each measured site with its points, in the order the app lists sites. Two
// devices may each have written a row for the same day: the later one counts.
export function measurementHistory(rows: readonly MeasurementRow[]): SiteHistory[] {
  return bodySiteSchema.options.flatMap((site) => {
    const byDay = new Map<LocalDate, MeasurementRow>()
    for (const row of rows) {
      if (row.site !== site || row.deletedAt !== null) continue
      const kept = byDay.get(row.localDate)
      if (kept === undefined || Date.parse(row.measuredAt) >= Date.parse(kept.measuredAt)) {
        byDay.set(row.localDate, row)
      }
    }
    const days = [...byDay.values()].toSorted((a, b) => a.localDate.localeCompare(b.localDate))
    const points = days.map(({ id, localDate, valueCm }, index) => {
      const before = days[index - 1]
      return {
        id,
        localDate,
        valueCm,
        changeCm: before === undefined ? null : difference(valueCm, before.valueCm),
      }
    })
    const latest = points.at(-1)
    return latest === undefined ? [] : [{ site, points, latest }]
  })
}

// The sites the sheet offers first: those measured on the most recent day, so
// the user's own routine comes back; before any measurement, the usual few.
export function usualSites(history: readonly SiteHistory[]): BodySite[] {
  const lastDay = history
    .map(({ latest }) => latest.localDate)
    .toSorted()
    .at(-1)
  if (lastDay === undefined) return [...domainConfig.bodyMeasurement.firstSites]
  return history.filter(({ latest }) => latest.localDate === lastDay).map(({ site }) => site)
}
