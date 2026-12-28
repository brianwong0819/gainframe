import {
  type CustomBarWeights,
  latestBarWeights,
  latestLive,
  type WeightUnit,
} from '@gainframe/shared'

import type { Repositories } from './repositories'
import type { GainframeDb } from './schema'

// The bar weights the user set (M1-18), as synced rows so they follow the
// account to a new device (L-051).
export function createBarWeightStore(db: GainframeDb, repositories: Repositories) {
  return {
    all: async (): Promise<CustomBarWeights> => latestBarWeights(await db.exerciseBars.toArray()),

    // Sets the weight that `next` works out from the stored one (undefined
    // without a row), read in the same transaction so quick taps all count
    // (L-073). Updates the latest row, so a change reaches other devices as an
    // update.
    async set(
      exerciseId: string,
      weightUnit: WeightUnit,
      next: (stored: number | undefined) => number,
    ): Promise<void> {
      await db.transaction('rw', db.exerciseBars, db.outbox, async () => {
        const rows = await db.exerciseBars
          .filter((row) => row.exerciseId === exerciseId && row.weightUnit === weightUnit)
          .toArray()
        const current = latestLive(rows)
        const barWeight = next(current?.barWeight)
        if (current === undefined) {
          await repositories.exerciseBars.create({ exerciseId, weightUnit, barWeight })
        } else if (current.barWeight !== barWeight) {
          await repositories.exerciseBars.update(current.id, { barWeight })
        }
      })
    },
  }
}
