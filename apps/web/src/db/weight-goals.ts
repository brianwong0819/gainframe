import { latestWeightGoal, type WeightGoal } from '@gainframe/shared'

import type { Repositories } from './repositories'
import type { GainframeDb } from './schema'

const isLoss = ({ goalKg, startKg }: Pick<WeightGoal, 'goalKg' | 'startKg'>) => goalKg < startKg

// The goal weight (M4-26), as a synced row so it follows the account to a new
// device (L-051).
export function createWeightGoalStore(db: GainframeDb, repositories: Repositories) {
  const live = () => db.weightGoals.filter((row) => row.deletedAt === null).toArray()
  return {
    async get(): Promise<WeightGoal | null> {
      return latestWeightGoal(await live())
    },

    // Updates the latest row, else creates one, so a change reaches other
    // devices as an update. `startKg` is the average the goal starts from; the
    // same goal keeps its first one, unless it now lies on the other side.
    async set(goal: Pick<WeightGoal, 'goalKg' | 'startKg'>): Promise<void> {
      await db.transaction('rw', db.weightGoals, db.outbox, async () => {
        const current = latestWeightGoal(await live())
        if (current === null) await repositories.weightGoals.create(goal)
        else if (current.goalKg !== goal.goalKg || isLoss(current) !== isLoss(goal)) {
          await repositories.weightGoals.update(current.id, goal)
        }
      })
    },

    // Every live row goes: two devices that set a goal before their first sync
    // hold one each, and the older one would come back.
    async remove(): Promise<void> {
      await db.transaction('rw', db.weightGoals, db.outbox, async () => {
        for (const { id } of await live()) await repositories.weightGoals.remove(id)
      })
    },
  }
}
