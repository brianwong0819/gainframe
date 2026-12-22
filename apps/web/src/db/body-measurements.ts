import { type BodySite, bodySiteSchema, toLocalDate } from '@gainframe/shared'

import type { Repositories } from './repositories'
import type { GainframeDb } from './schema'

/**
 * Saves the sites measured just now, all or none. Measuring a site again on
 * the same day corrects that day's row, so a day keeps one value per site.
 * Read them with `measurementHistory` over `db.bodyMeasurements`.
 */
export async function saveMeasurements(
  db: GainframeDb,
  repos: Repositories,
  {
    valuesCm,
    measuredAt,
    timeZone,
  }: {
    valuesCm: Partial<Record<BodySite, number>>
    measuredAt: string
    timeZone: string
  },
): Promise<void> {
  const localDate = toLocalDate(measuredAt, timeZone)
  await db.transaction('rw', db.bodyMeasurements, db.outbox, async () => {
    const today = await db.bodyMeasurements.where('localDate').equals(localDate).toArray()
    for (const site of bodySiteSchema.options) {
      const valueCm = valuesCm[site]
      if (valueCm === undefined) continue
      // The latest of the day's rows, the one `measurementHistory` shows.
      const row = today
        .filter((other) => other.site === site && other.deletedAt === null)
        .toSorted((a, b) => Date.parse(a.measuredAt) - Date.parse(b.measuredAt))
        .at(-1)
      if (row === undefined) {
        await repos.bodyMeasurements.create({ site, valueCm, measuredAt, localDate })
      } else {
        await repos.bodyMeasurements.update(row.id, { valueCm, measuredAt })
      }
    }
  })
}
