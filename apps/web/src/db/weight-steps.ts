import {
  type CustomWeightSteps,
  type Equipment,
  latestWeightSteps,
  type WeightStep,
  type WeightUnit,
} from '@gainframe/shared'

import type { Repositories } from './repositories'
import type { GainframeDb } from './schema'

// The user's weight steps (M4-09), as synced rows so they follow the account to
// a new device (L-051). Equipment without a row uses the configured default.
export function createWeightStepStore(db: GainframeDb, repositories: Repositories) {
  const live = () => db.weightSteps.filter((row) => row.deletedAt === null).toArray()
  return {
    async all(): Promise<CustomWeightSteps> {
      return latestWeightSteps(await live())
    },

    // Updates the latest row for the equipment and unit, else creates one, so
    // a change reaches other devices as an update; the latest change wins.
    async set(equipment: Equipment, weightUnit: WeightUnit, step: number): Promise<void> {
      await db.transaction('rw', db.weightSteps, db.outbox, async () => {
        const current = (await live())
          .filter((row) => row.equipment === equipment && row.weightUnit === weightUnit)
          .reduce<WeightStep | undefined>(
            (latest, row) =>
              latest === undefined || row.updatedAt > latest.updatedAt ? row : latest,
            undefined,
          )
        if (current === undefined) {
          await repositories.weightSteps.create({ equipment, weightUnit, step })
        } else if (current.step !== step) {
          await repositories.weightSteps.update(current.id, { step })
        }
      })
    },
  }
}
