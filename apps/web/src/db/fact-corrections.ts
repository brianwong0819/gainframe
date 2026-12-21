import type { CorrectableFact, FactCorrectionValue } from '@gainframe/shared'

import type { Repositories } from './repositories'
import type { GainframeDb } from './schema'

// The user's corrections of the learned facts (M9-02), as synced rows so they
// follow the account to a new device (L-051). Read them with
// `latestCorrections` over `db.factCorrections`.
export function createFactCorrectionStore(db: GainframeDb, repositories: Repositories) {
  const liveRows = (fact: CorrectableFact) =>
    db.factCorrections
      .filter((row) => row.deletedAt === null && row.correction.fact === fact)
      .toArray()

  return {
    // Updates the latest row of the fact, else creates one, so a change
    // reaches other devices as an update; the latest change wins.
    async set(correction: FactCorrectionValue): Promise<void> {
      await db.transaction('rw', db.factCorrections, db.outbox, async () => {
        const latest = (await liveRows(correction.fact))
          .toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt))
          .at(0)
        if (latest === undefined) {
          await repositories.factCorrections.create({ correction })
        } else {
          await repositories.factCorrections.update(latest.id, { correction })
        }
      })
    },

    // Hands the fact back to the rules: deletes every live row of it, also
    // one another device made before this one synced.
    async clear(fact: CorrectableFact): Promise<void> {
      await db.transaction('rw', db.factCorrections, db.outbox, async () => {
        for (const row of await liveRows(fact)) await repositories.factCorrections.remove(row.id)
      })
    },
  }
}
