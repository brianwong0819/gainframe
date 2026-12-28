import { and, eq, isNull, lt, or } from 'drizzle-orm'

import type { Database } from '../db/client.ts'
import { syncState } from '../db/schema.ts'

const HOUR_MS = 3_600_000

// Records when the account was last used, at most once an hour. An update only:
// a token can outlive its account (M2-10), and must not bring its row back.
export async function markSeen(db: Database, userId: string, now: Date): Promise<void> {
  await db
    .update(syncState)
    .set({ lastSeenAt: now.toISOString() })
    .where(
      and(
        eq(syncState.userId, userId),
        or(
          isNull(syncState.lastSeenAt),
          lt(syncState.lastSeenAt, new Date(now.getTime() - HOUR_MS).toISOString()),
        ),
      ),
    )
}
