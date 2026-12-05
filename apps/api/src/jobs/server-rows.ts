import { randomBytes } from 'node:crypto'

import { uuidv7 } from '@gainframe/shared'
import { eq, sql } from 'drizzle-orm'

import type { Database } from '../db/client.ts'
import { deletedUsers, syncState } from '../db/schema.ts'

// Rows the server writes itself and the device pulls (plateau analyses,
// weekly summaries): each is written with the user's next `server_version`
// under the sync state lock, as a push does, so a pull pages it in order and
// an account deleted meanwhile does not get it back.

type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0]

/** Thrown inside the transaction to roll back the sync state it created. */
export class AccountGone extends Error {}

export const serverRowId = (now: Date) => uuidv7(now.getTime(), randomBytes(10))

/**
 * The user's next `server_version` for a new row, creating the sync state of
 * a user who never pushed. Throws `AccountGone` for a deleted account.
 */
export async function claimServerVersion(tx: Transaction, userId: string): Promise<number> {
  const [state] = await tx
    .insert(syncState)
    .values({ userId, serverVersion: 1 })
    .onConflictDoUpdate({
      target: syncState.userId,
      set: { serverVersion: sql`${syncState.serverVersion} + 1` },
    })
    .returning({ serverVersion: syncState.serverVersion })
  if (state === undefined) throw new Error('sync state upsert returned no row')
  const [deleted] = await tx
    .select({ userId: deletedUsers.userId })
    .from(deletedUsers)
    .where(eq(deletedUsers.userId, userId))
  if (deleted !== undefined) throw new AccountGone()
  return state.serverVersion
}

/**
 * The user's next `server_version` for an update of a row written earlier;
 * null when the account was deleted since, which removed its sync state.
 */
export async function nextServerVersion(tx: Transaction, userId: string): Promise<number | null> {
  const [state] = await tx
    .update(syncState)
    .set({ serverVersion: sql`${syncState.serverVersion} + 1` })
    .where(eq(syncState.userId, userId))
    .returning({ serverVersion: syncState.serverVersion })
  return state?.serverVersion ?? null
}
