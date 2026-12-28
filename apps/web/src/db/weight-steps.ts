import {
  type CustomWeightSteps,
  type Equipment,
  latestLive,
  latestWeightSteps,
  nextStepChoice,
  weightStepFor,
  type WeightUnit,
} from '@gainframe/shared'

import type { Repositories } from './repositories'
import type { GainframeDb } from './schema'

// The user's weight steps (M4-09), as synced rows so they follow the account to
// a new device (L-051). Equipment without a row uses the configured default.
export function createWeightStepStore(db: GainframeDb, repositories: Repositories) {
  const all = async (): Promise<CustomWeightSteps> =>
    latestWeightSteps(await db.weightSteps.toArray())

  // Updates the latest row for the equipment and unit, else creates one, so
  // a change reaches other devices as an update; the latest change wins.
  async function write(equipment: Equipment, weightUnit: WeightUnit, step: number) {
    const rows = await db.weightSteps
      .filter((row) => row.equipment === equipment && row.weightUnit === weightUnit)
      .toArray()
    const current = latestLive(rows)
    if (current === undefined) {
      await repositories.weightSteps.create({ equipment, weightUnit, step })
    } else if (current.step !== step) {
      await repositories.weightSteps.update(current.id, { step })
    }
  }

  return {
    all,

    async set(equipment: Equipment, weightUnit: WeightUnit, step: number): Promise<void> {
      await db.transaction('rw', db.weightSteps, db.outbox, () =>
        write(equipment, weightUnit, step),
      )
    },

    // Moves along the common steps from the stored one, read in the same
    // transaction so quick taps all count (L-073).
    async step(equipment: Equipment, weightUnit: WeightUnit, direction: -1 | 1): Promise<void> {
      await db.transaction('rw', db.weightSteps, db.outbox, async () => {
        const step = weightStepFor(equipment, weightUnit, await all())
        await write(equipment, weightUnit, nextStepChoice(step, weightUnit, direction))
      })
    },
  }
}
