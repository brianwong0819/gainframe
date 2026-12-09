import {
  latestProgressionSetting,
  type ProgressionChoice,
  type ProgressionSetting,
} from '@gainframe/shared'

import type { Repositories } from './repositories'
import type { GainframeDb } from './schema'

// Whether the workout suggests adding weight and after how many workouts at
// the top of the range (M4-15), as a synced row so it follows the account to a
// new device (L-051). Without a row the suggestion is on with the default.
export function createProgressionSettingStore(db: GainframeDb, repositories: Repositories) {
  const live = () => db.progressionSettings.filter((row) => row.deletedAt === null).toArray()
  return {
    async get(): Promise<ProgressionChoice> {
      return latestProgressionSetting(await live())
    },

    // Updates the latest row, else creates one, so a change reaches other
    // devices as an update; the latest change wins.
    async set(change: Partial<ProgressionChoice>): Promise<void> {
      await db.transaction('rw', db.progressionSettings, db.outbox, async () => {
        const rows = await live()
        const next = { ...latestProgressionSetting(rows), ...change }
        const current = rows.reduce<ProgressionSetting | undefined>(
          (latest, row) =>
            latest === undefined || row.updatedAt > latest.updatedAt ? row : latest,
          undefined,
        )
        if (current === undefined) {
          await repositories.progressionSettings.create(next)
        } else if (current.enabled !== next.enabled || current.topWorkouts !== next.topWorkouts) {
          await repositories.progressionSettings.update(current.id, next)
        }
      })
    },
  }
}
