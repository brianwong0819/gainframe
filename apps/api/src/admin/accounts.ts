import { type AdminAccount, type AdminOverview, syncConfig } from '@gainframe/shared'
import { eq, gte, sql, sum } from 'drizzle-orm'

import type { Database } from '../db/client.ts'
import { aiUsage, syncState } from '../db/schema.ts'
import type { DirectoryUser } from './directory.ts'

const NO_AI_USE = { calls: 0, costMicroUsd: 0 }

// What the page shows from the database: sizes, switches and AI use. The tables
// with food, weight and training are never read here.
export async function readUse(db: Database, now: Date) {
  const monthStart = `${now.toISOString().slice(0, 7)}-01`
  const [states, use, size] = await Promise.all([
    db.select().from(syncState),
    db
      .select({
        userId: aiUsage.userId,
        calls: sum(aiUsage.calls).mapWith(Number),
        costMicroUsd: sum(aiUsage.costMicroUsd).mapWith(Number),
      })
      .from(aiUsage)
      .where(gte(aiUsage.day, monthStart))
      .groupBy(aiUsage.userId),
    db.execute<{ bytes: string }>(sql`select pg_database_size(current_database()) as bytes`),
  ])
  return {
    states: new Map(states.map((state) => [state.userId, state])),
    ai: new Map(use.map(({ userId, ...counts }) => [userId, counts])),
    databaseBytes: Number(size.rows[0]?.bytes),
  }
}

type Use = Awaited<ReturnType<typeof readUse>>

export const totalAiUse = ({ ai }: Use): AdminOverview['ai'] =>
  [...ai.values()].reduce(
    (total, { calls, costMicroUsd }) => ({
      calls: total.calls + calls,
      costMicroUsd: total.costMicroUsd + costMicroUsd,
    }),
    NO_AI_USE,
  )

export function adminAccount(
  { id, email, joinedAt }: DirectoryUser,
  { states, ai }: Use,
  aiAllowed: boolean,
): AdminAccount {
  const state = states.get(id)
  return {
    id,
    email,
    joinedAt,
    lastSeenAt: state?.lastSeenAt ?? null,
    storedBytes: state?.storedBytes ?? 0,
    limitMb: state?.limitMb ?? syncConfig.accountMbMax,
    backupPaused: (state?.backupPausedAt ?? null) !== null,
    aiAllowed,
    ai: ai.get(id) ?? NO_AI_USE,
  }
}

// An account has no row before its first backup, so the settings are upserted.
// `server_version` and `stored_bytes`, which sync counts on, are left alone.
// The default limit is stored as null, so the account follows a later default.
export async function saveLimit(db: Database, userId: string, limitMb: number): Promise<void> {
  const stored = limitMb === syncConfig.accountMbMax ? null : limitMb
  await db
    .insert(syncState)
    .values({ userId, limitMb: stored })
    .onConflictDoUpdate({ target: syncState.userId, set: { limitMb: stored } })
}

export async function pauseBackup(db: Database, userId: string, now: Date): Promise<void> {
  const backupPausedAt = now.toISOString()
  await db
    .insert(syncState)
    .values({ userId, backupPausedAt })
    .onConflictDoUpdate({ target: syncState.userId, set: { backupPausedAt } })
}

export async function resumeBackup(db: Database, userId: string): Promise<void> {
  await db.update(syncState).set({ backupPausedAt: null }).where(eq(syncState.userId, userId))
}
