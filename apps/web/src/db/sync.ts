// The device side of sync (ADR-0003): which outbox rows to push next, which
// entries a push settles, and how a pulled page is applied. Only src/sync calls
// these; the network side lives there.
import {
  pulledRowSchemas,
  type PulledTableName,
  pulledTableNameSchema,
  type PushRejection,
  pushRejectionSchema,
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

// One row to push, with the outbox entries read for it: the push settles those,
// and any later one is a change made while it was sent.
export interface PushEntry {
  table: SyncedTableName
  rowId: string
  seqs: number[]
  row: SyncedRow & Record<string, unknown>
}

const keyOf = (table: string, rowId: string) => `${table} ${rowId}`

function syncedTable(db: GainframeDb, table: PulledTableName) {
  return db.table<SyncedRow & Record<string, unknown>, string>(table)
}

// The stored rows of several tables by `keyOf`, each table read in one request:
// a first backup or download moves thousands of rows, and one request a row
// made it several times slower (M7-50).
async function readRows(
  db: GainframeDb,
  wanted: readonly { table: PulledTableName; rowId: string }[],
) {
  const rows = new Map<string, SyncedRow & Record<string, unknown>>()
  for (const [table, entries] of Map.groupBy(wanted, (entry) => entry.table)) {
    const found = await syncedTable(db, table).bulkGet(entries.map(({ rowId }) => rowId))
    for (const row of found) if (row !== undefined) rows.set(keyOf(table, row.id), row)
  }
  return rows
}

async function writeRows(
  db: GainframeDb,
  changed: readonly { table: PulledTableName; row: SyncedRow & Record<string, unknown> }[],
) {
  for (const [table, entries] of Map.groupBy(changed, (entry) => entry.table)) {
    await syncedTable(db, table).bulkPut(entries.map(({ row }) => row))
  }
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

// Why the account takes no change at all: it holds as much as it may (M2-15), or
// the owner of the app paused its backup (M2-17).
const accountStopSchema = pushRejectionSchema.extract(['account_full', 'account_paused'])
export type AccountStop = z.infer<typeof accountStopSchema>
export const isAccountStop = (reason: PushRejection): reason is AccountStop =>
  accountStopSchema.safeParse(reason).success

// Everything the backup status reads, for one live query: the reads start
// together, so Dexie observes all of them (L-026). `queued` counts outbox
// entries, which grows with every write; `accountStop` is why the account
// took no change, if it did; the rest is `countPending`.
export async function readBackupState(db: GainframeDb) {
  const [session, entries, refused, lastSync] = await Promise.all([
    db.settings.get('authSession'),
    db.outbox.toArray(),
    db.refusedRows.toArray(),
    db.settings.get('lastSyncAt'),
  ])
  return {
    session: parseSession(session),
    accountStop: refused.map((row) => row.reason).find(isAccountStop) ?? null,
    queued: entries.length,
    ...countPending(entries, refused),
    lastSyncAt: lastSync?.value ?? null,
  }
}

// Queues the refused rows that are due again, behind the changes already
// waiting: those refused by another release of the app, or long enough ago. A
// row the account took no change for keeps its record, dated now, until a push
// settles it: the account is still full or paused while the device is offline.
export async function requeueRefused(db: GainframeDb, release: string, now: Date): Promise<void> {
  await db.transaction('rw', db.outbox, db.refusedRows, async () => {
    const rows = await requeueWhere(
      db,
      (row) =>
        row.release !== release ||
        now.getTime() - Date.parse(row.refusedAt) >= syncConfig.resendRefusedAfterMs,
    )
    await db.refusedRows.bulkPut(
      rows
        .filter((row) => isAccountStop(row.reason))
        .map((row) => ({ ...row, release, refusedAt: now.toISOString() })),
    )
  })
}

async function requeueWhere(db: GainframeDb, due: (row: RefusedRow) => boolean) {
  const rows = await db.refusedRows.filter(due).toArray()
  await db.outbox.bulkAdd(rows.map(({ table, rowId }) => ({ table, rowId })))
  await db.refusedRows.bulkDelete(rows.map(({ table, rowId }) => [table, rowId]))
  return rows
}

// The next rows to push, in the order they were first changed, each once with
// its current values. Entries whose row no longer exists are dropped. The outbox
// is read a part at a time, since a first backup queues the whole log and every
// batch would read all of it again (M7-50); a row changed again behind the part
// read is sent once more with a later batch, which the server ignores.
export async function readPushBatch(db: GainframeDb, max: number): Promise<PushEntry[]> {
  return db.transaction('rw', [db.outbox, ...syncedTables(db)], async () => {
    const batch: PushEntry[] = []
    const missing: number[] = []
    let readTo = 0
    while (batch.length < max) {
      const part = await db.outbox
        .where('seq')
        .above(readTo)
        .limit(syncConfig.outboxReadMax)
        .toArray()
      const last = part.at(-1)
      if (last === undefined) break
      readTo = last.seq
      const rows = await readRows(db, part)
      const inBatch = new Map(batch.map((entry) => [keyOf(entry.table, entry.rowId), entry]))
      for (const { seq, table, rowId } of part) {
        const key = keyOf(table, rowId)
        const row = rows.get(key)
        const known = inBatch.get(key)
        if (row === undefined) {
          missing.push(seq)
        } else if (known !== undefined) {
          known.seqs.push(seq)
        } else if (batch.length < max) {
          const entry = { table, rowId, seqs: [seq], row }
          batch.push(entry)
          inBatch.set(key, entry)
        }
      }
    }
    await db.outbox.bulkDelete(missing)
    return batch
  })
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
// did not have are queued again as soon as it takes an exercise, and those of a
// full or paused account as soon as a push shows that it no longer is. Returns
// the rows rejected for good, and how many entries were removed.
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
    const rows = await readRows(db, held)
    await writeRows(
      db,
      held.flatMap(({ table, rowId }) => {
        const row = rows.get(keyOf(table, rowId))
        return row?.userId === null ? [{ table, row: { ...row, userId } }] : []
      }),
    )
    await db.refusedRows.bulkDelete(held.map(({ table, rowId }) => [table, rowId]))
    if (held.some((entry) => entry.table === 'exercises')) {
      await requeueWhere(db, (row) => row.reason === 'unknown_exercise')
    }
    const stop = rejected.map(({ result }) => result.reason).find(isAccountStop)
    if (stop !== undefined || results.some(({ status }) => status === 'applied')) {
      await requeueWhere(db, (row) => isAccountStop(row.reason) && row.reason !== stop)
    }
    for (const { table, rowId, result } of rejected) {
      // Gone when the device was cleared while the push was on its way.
      if ((await syncedTable(db, table).get(rowId)) === undefined) continue
      const { reason } = result
      await db.refusedRows.put({ table, rowId, reason, release, refusedAt: at.toISOString() })
    }
    const seqs = settled.flatMap((entry) => entry.seqs)
    await db.outbox.bulkDelete(seqs)
    return seqs.length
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
    const readable = rows.flatMap((pulled) => {
      const parsed = pulledRowSchemas[pulled.table].safeParse(pulled.row)
      if (parsed.success) return [{ table: pulled.table, rowId: parsed.data.id, row: parsed.data }]
      invalid.push(pulled)
      return []
    })
    const stored = await readRows(db, readable)
    // How far the pulled version is ahead of the stored one.
    const aheadMs = ({ table, rowId, row }: (typeof readable)[number]) => {
      const local = stored.get(keyOf(table, rowId))
      return local === undefined
        ? Infinity
        : Date.parse(row.updatedAt) - Date.parse(local.updatedAt)
    }
    await writeRows(
      db,
      readable.filter((pulled) => aheadMs(pulled) > 0),
    )
    const current = new Set(
      readable
        .filter((pulled) => aheadMs(pulled) >= 0)
        .map(({ table, rowId }) => keyOf(table, rowId)),
    )
    await db.refusedRows.filter(({ table, rowId }) => current.has(keyOf(table, rowId))).delete()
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
