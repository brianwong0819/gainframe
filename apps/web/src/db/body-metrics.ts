import { type BodyMetric, instantAt, type LocalDate, toLocalDate } from '@gainframe/shared'

import { liveRows } from './live-rows'
import { currentProfile } from './profile'
import type { Repositories } from './repositories'
import type { GainframeDb } from './schema'

const NOON = 12

/** Every live weigh-in, oldest first. */
export async function liveBodyMetrics(db: GainframeDb): Promise<BodyMetric[]> {
  const live = await liveRows(db.bodyMetrics)
  return live.toSorted((a, b) => Date.parse(a.measuredAt) - Date.parse(b.measuredAt))
}

/** The weigh-ins with the phase their target rate depends on, for the weight card and page. */
export async function weightData(db: GainframeDb) {
  const [rows, profile] = await Promise.all([liveBodyMetrics(db), currentProfile(db)])
  return { rows, phase: profile?.phase ?? null }
}

export interface WeighIn {
  weightKg: number
  bodyFatPct: number | null
  skeletalMuscleKg: number | null
}

/**
 * Saves the weigh-in of `localDate`, today or an earlier day. A day keeps one
 * weight: saving again corrects the row every reader shows, the day's last, and
 * deletes any other, such as one written by a second device. An earlier day
 * keeps the time it was measured at, or takes noon when it had no weigh-in.
 */
export async function saveWeighIn(
  db: GainframeDb,
  repos: Repositories,
  values: WeighIn & { localDate: LocalDate; now: string; timeZone: string },
): Promise<BodyMetric> {
  const { localDate, now, timeZone, ...weighIn } = values
  const isToday = localDate === toLocalDate(now, timeZone)
  return db.transaction('rw', db.bodyMetrics, db.outbox, async () => {
    const day = await weighInsOf(db, localDate)
    const shown = day.pop()
    for (const { id } of day) await repos.bodyMetrics.remove(id)
    return shown === undefined
      ? repos.bodyMetrics.create({
          ...weighIn,
          measuredAt: isToday ? now : instantAt(localDate, NOON, timeZone),
          localDate,
          fatMassKg: null,
          source: 'manual',
        })
      : repos.bodyMetrics.update(shown.id, { ...weighIn, ...(isToday && { measuredAt: now }) })
  })
}

/** Deletes a day's weigh-in: every row of it, or an older one would take its place. */
export async function deleteWeighIn(
  db: GainframeDb,
  repos: Repositories,
  localDate: LocalDate,
): Promise<void> {
  await db.transaction('rw', db.bodyMetrics, db.outbox, async () => {
    for (const { id } of await weighInsOf(db, localDate)) await repos.bodyMetrics.remove(id)
  })
}

const weighInsOf = async (db: GainframeDb, localDate: LocalDate) =>
  (await liveBodyMetrics(db)).filter((metric) => metric.localDate === localDate)
