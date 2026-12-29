import { adminConfig, type AiAccess } from '@gainframe/shared'
import { eq } from 'drizzle-orm'

import type { Database } from '../db/client.ts'
import { deletedUsers, syncState } from '../db/schema.ts'
import { AccountDeletedError } from '../sync/push.ts'

const DAY_MS = 86_400_000

type RequestColumns = Pick<typeof syncState.$inferSelect, 'aiRequestedAt' | 'aiDeclinedAt'>

function requestState(row: RequestColumns | undefined, now: Date): AiAccess {
  if (row === undefined) return { state: 'none' }
  if (row.aiRequestedAt !== null) return { state: 'requested', requestedAt: row.aiRequestedAt }
  if (row.aiDeclinedAt === null) return { state: 'none' }
  const askAgainAt = new Date(Date.parse(row.aiDeclinedAt) + adminConfig.aiAskAgainDays * DAY_MS)
  if (askAgainAt <= now) return { state: 'none' }
  return { state: 'declined', askAgainAt: askAgainAt.toISOString() }
}

/** Where the request of a user without AI stands. */
export async function readAiRequest(db: Database, userId: string, now: Date): Promise<AiAccess> {
  const [row] = await db.select().from(syncState).where(eq(syncState.userId, userId))
  return requestState(row, now)
}

/**
 * Records the user's request and returns where it stands. An open request keeps
 * its date and a recent refusal stands, so asking again changes nothing. An
 * account that never backed up has no row yet, so the request may insert it.
 */
export async function requestAi(db: Database, userId: string, now: Date): Promise<AiAccess> {
  return db.transaction(async (tx) => {
    await tx.insert(syncState).values({ userId }).onConflictDoNothing()
    const [row] = await tx
      .select()
      .from(syncState)
      .where(eq(syncState.userId, userId))
      .for('update')
    // Read after the lock, as a push does: a token outlives its account (M2-10).
    const deleted = await tx.select().from(deletedUsers).where(eq(deletedUsers.userId, userId))
    if (deleted.length > 0) throw new AccountDeletedError()
    const current = requestState(row, now)
    if (current.state !== 'none') return current
    const requestedAt = now.toISOString()
    await tx
      .update(syncState)
      .set({ aiRequestedAt: requestedAt, aiDeclinedAt: null })
      .where(eq(syncState.userId, userId))
    return { state: 'requested', requestedAt }
  })
}
