// The device side of sync (ADR-0003): which outbox rows to push next, which
// entries a push settles, and how a pulled page is applied. Only src/sync calls
// these; the network side lives there.
import {
  pulledRowSchemas,
  type PulledTableName,
  pulledTableNameSchema,
  type PushResult,
  syncConfig,
  type SyncedTableName,
  syncedTableNameSchema,
} from '@gainframe/shared'
import { z } from 'zod'

import { parseSession } from './auth-session'
import type { GainframeDb, OutboxEntry, RefusedRow } from './schema'

interface SyncedRow {
  id: string
  userId: string | null
  updatedAt: string
}

// One row to push, with the highest outbox `seq` read for it: entries up to that
// seq are settled by the push, later ones are changes made while it was sent.
export interface PushEntry {
  table: SyncedTableName
  rowId: string
  maxSeq: number
  row: Record<string, unknown>
}

const keyOf = (table: string, rowId: string) => `${table} ${rowId}`

function syncedTable(db: GainframeDb, table: PulledTableName) {
  return db.table<SyncedRow & Record<string, unknown>, string>(table)
}

const syncedTables = (db: GainframeDb) =>
  syncedTableNameSchema.options.map((table) => syncedTable(db, table))

// The number of rows with changes the account does not hold: queued or refused.
export async function pendingRowCount(db: GainframeDb): Promise<number> {
  const [entries, refused] = await Promise.all([db.outbox.toArray(), db.refusedRows.toArray()])
  return countPending(entries, refused).pending
}

// `pending` counts every row the account does not hold as it is here;
// `refused` those of them that are not in the outbox, so no push is about to
// send them.
function countPending(entries: OutboxEntry[], refusedRows: RefusedRow[]) {
  const queued = new Set(entries.map((entry) => keyOf(entry.table, entry.rowId)))
  const refused = refusedRows.filter((row) => !queued.has(keyOf(row.table, row.rowId))).length
  return { pending: queued.size + refused, refused }
}

// Everything the backup status reads, for one live query: the reads start
// together, so Dexie observes all of them (L-026). `queued` counts outbox
// entries, which grows with every write; the rest is `countPending`.
export async function readBackupState(db: GainframeDb) {
  const [session, entries, refused, lastSync] = await Promise.all([
    db.settings.get('authSession'),
    db.outbox.toArray(),
    db.refusedRows.toArray(),
    db.settings.get('lastSyncAt'),
  ])
  return {
    session: parseSession(session),
    queued: entries.length,
    ...countPending(entries, refused),
    lastSyncAt: lastSync?.value ?? null,
  }
}

// Queues the refused rows that are due again, behind the changes already
// waiting: those refused by another release of the app, or long enough ago.
export async function requeueRefused(db: GainframeDb, release: string, now: Date): Promise<void> {
  await db.transaction('rw', db.outbox, db.refusedRows, () =>
    requeueWhere(
      db,
      (row) =>
        row.release !== release ||
        now.getTime() - Date.parse(row.refusedAt) >= syncConfig.resendRefusedAfterMs,
    ),
  )
}

async function requeueWhere(db: GainframeDb, due: (row: RefusedRow) => boolean) {
  const rows = await db.refusedRows.filter(due).toArray()
  await db.outbox.bulkAdd(rows.map(({ table, rowId }) => ({ table, rowId })))
  await db.refusedRows.bulkDelete(rows.map(({ table, rowId }) => [table, rowId]))
}

// The next rows to push, in the order they were first changed, each once with
// its current values. Entries whose row no longer exists are dropped.
export async function readPushBatch(db: GainframeDb, max: number): Promise<PushEntry[]> {
  return db.transaction('rw', [db.outbox, ...syncedTables(db)], async () => {
    const rows = new Map<string, Omit<PushEntry, 'row'>>()
    await db.outbox.orderBy('seq').each((entry) => {
      const key = keyOf(entry.table, entry.rowId)
      const known = rows.get(key)
      if (known !== undefined) known.maxSeq = entry.seq
      else rows.set(key, { table: entry.table, rowId: entry.rowId, maxSeq: entry.seq })
    })
    const batch: PushEntry[] = []
    const missing: Omit<PushEntry, 'row'>[] = []
    for (const entry of rows.values()) {
      if (batch.length === max) break
      const row = await syncedTable(db, entry.table).get(entry.rowId)
      if (row === undefined) missing.push(entry)
      else batch.push({ ...entry, row })
    }
    await removeEntries(db, missing)
    return batch
  })
}

async function removeEntries(db: GainframeDb, settled: Omit<PushEntry, 'row'>[]) {
  if (settled.length === 0) return 0
  const upTo = new Map(settled.map((entry) => [keyOf(entry.table, entry.rowId), entry.maxSeq]))
  return db.outbox
    .filter((entry) => entry.seq <= (upTo.get(keyOf(entry.table, entry.rowId)) ?? -1))
    .delete()
}

// A row the server refused for good, with its reason for the error log.
export interface RejectedRow {
  table: SyncedTableName
  rowId: string
  result: Extract<PushResult, { status: 'rejected' }>
}

// Who pushed, with which release of the app, and when.
export interface PushAttempt {
  userId: string
  release: string
  at: Date
}

// Removes the outbox entries a push settled, and sets `userId` on each row the
// account now holds (applied, or ignored because the account has it already),
// which is how the device tells what is backed up (M2-06). A row rejected for
// clock skew stays queued: once the device clock is right, the next push can
// succeed. A row rejected for good leaves the outbox, so it cannot hold up the
// rows behind it, and is recorded in `refusedRows` until the account holds it
// (`requeueRefused` sends it again). Rows refused for an exercise the account
// did not have are queued again as soon as it takes an exercise. Returns the
// rows rejected for good, and how many entries were removed.
export async function settlePush(
  db: GainframeDb,
  { userId, release, at }: PushAttempt,
  batch: PushEntry[],
  results: PushResult[],
): Promise<{ removed: number; rejected: RejectedRow[] }> {
  const settled: PushEntry[] = []
  const held: PushEntry[] = []
  const rejected: RejectedRow[] = []
  batch.forEach((entry, index) => {
    const result = results[index]
    if (result === undefined) return
    if (result.status === 'rejected') {
      if (result.reason === 'clock_skew') return
      rejected.push({ table: entry.table, rowId: entry.rowId, result })
    } else {
      held.push(entry)
    }
    settled.push(entry)
  })
  const tables = [db.outbox, db.refusedRows, ...syncedTables(db)]
  const removed = await db.transaction('rw', tables, async () => {
    for (const entry of held) {
      const table = syncedTable(db, entry.table)
      const row = await table.get(entry.rowId)
      if (row?.userId === null) await table.put({ ...row, userId })
    }
    await db.refusedRows.bulkDelete(held.map(({ table, rowId }) => [table, rowId]))
    if (held.some((entry) => entry.table === 'exercises')) {
      await requeueWhere(db, (row) => row.reason === 'unknown_exercise')
    }
    for (const { table, rowId, result } of rejected) {
      // Gone when the device was cleared while the push was on its way.
      if ((await syncedTable(db, table).get(rowId)) === undefined) continue
      const { reason } = result
      await db.refusedRows.put({ table, rowId, reason, release, refusedAt: at.toISOString() })
    }
    return removeEntries(db, settled)
  })
  return { removed, rejected }
}

const cursorSchema = z.object({ userId: z.string(), cursor: z.int().min(0) })

// The pull cursor of this account. A cursor saved for another account, or none,
// starts from the beginning.
export async function readCursor(db: GainframeDb, userId: string): Promise<number> {
  const setting = await db.settings.get('syncCursor')
  if (setting === undefined) return 0
  try {
    const stored = cursorSchema.safeParse(JSON.parse(setting.value))
    return stored.success && stored.data.userId === userId ? stored.data.cursor : 0
  } catch {
    return 0
  }
}

export interface PulledRow {
  table: PulledTableName
  row: Record<string, unknown>
}

// Applies one pulled page and stores its cursor in the same transaction, only
// while `userId` is still the signed-in account. A row replaces the local one
// only when its `updatedAt` is later (the server's rule), and creates no outbox
// entry. A row the account holds in this version or a later one is no longer
// refused. Returns the rows that failed their schema, which are skipped.
export async function applyPulledPage(
  db: GainframeDb,
  userId: string,
  rows: PulledRow[],
  cursor: number,
): Promise<PulledRow[]> {
  const tables = pulledTableNameSchema.options.map((table) => syncedTable(db, table))
  return db.transaction('rw', [db.settings, db.refusedRows, ...tables], async () => {
    // A sign-out or a cleared device while the page was on its way: the rows
    // belong to an account no longer on this device.
    if (parseSession(await db.settings.get('authSession'))?.userId !== userId) {
      throw new Error('pulled page for an account no longer signed in')
    }
    const invalid: PulledRow[] = []
    for (const pulled of rows) {
      const parsed = pulledRowSchemas[pulled.table].safeParse(pulled.row)
      if (!parsed.success) {
        invalid.push(pulled)
        continue
      }
      const table = syncedTable(db, pulled.table)
      const local = await table.get(parsed.data.id)
      const { id, updatedAt } = parsed.data
      const pulledAt = Date.parse(updatedAt)
      const localAt = local === undefined ? -Infinity : Date.parse(local.updatedAt)
      if (pulledAt > localAt) await table.put(parsed.data)
      if (pulledAt >= localAt) {
        await db.refusedRows.where({ table: pulled.table, rowId: id }).delete()
      }
    }
    await db.settings.put({ key: 'syncCursor', value: JSON.stringify({ userId, cursor }) })
    return invalid
  })
}

export async function saveLastSync(db: GainframeDb, at: Date): Promise<void> {
  await db.settings.put({ key: 'lastSyncAt', value: at.toISOString() })
}

export async function loadLastSync(db: GainframeDb): Promise<string | null> {
  const setting = await db.settings.get('lastSyncAt')
  return setting?.value ?? null
}
