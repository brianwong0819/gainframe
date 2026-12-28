import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { type Exercise, type PushResult, syncConfig } from '@gainframe/shared'

import { saveSession } from './auth-session'
import { clearAllData } from './clear'
import { createRepositories, type NewRow } from './repositories'
import { GainframeDb } from './schema'
import {
  applyPulledPage,
  pendingRowCount,
  readBackupState,
  readCursor,
  readPushBatch,
  requeueRefused,
  settlePush,
} from './sync'

let db: GainframeDb
let clock: Date
let repos: ReturnType<typeof createRepositories>

beforeEach(async () => {
  db = new GainframeDb('test', { indexedDB: new IDBFactory(), IDBKeyRange })
  await saveSession(db, {
    userId: 'sub-1',
    email: 'someone@example.com',
    accessToken: 'access',
    accessExpiresAt: '2026-11-22T07:00:00.000Z',
    refreshToken: 'refresh',
    expired: false,
    method: 'email',
  })
  clock = new Date('2026-11-22T06:00:00.000Z')
  repos = createRepositories(db, () => clock)
})

afterEach(() => {
  db.close()
})

const exercise: NewRow<Exercise> = {
  nameZh: '上斜哑铃卧推',
  nameEn: null,
  muscle: 'chest',
  secondaryMuscles: [],
  equipment: 'dumbbell',
  defaultRestS: 120,
  cues: null,
  logType: 'weight_reps',
}

const attempt = () => ({ userId: 'sub-1', release: 'r1', at: clock })
const refusal: PushResult = { status: 'rejected', reason: 'invalid', issues: ['defaultRestS'] }

function tick() {
  clock = new Date(clock.getTime() + 1000)
}

describe('push batch', () => {
  it('sends each changed row once, with its current values, in first-change order', async () => {
    const first = await repos.exercises.create(exercise)
    tick()
    const second = await repos.exercises.create({ ...exercise, nameZh: '二' })
    tick()
    await repos.exercises.update(first.id, { defaultRestS: 90 })

    const batch = await readPushBatch(db, 200)
    expect(batch.map((entry) => [entry.rowId, entry.seqs])).toEqual([
      [first.id, [1, 3]],
      [second.id, [2]],
    ])
    expect(batch[0]?.row).toMatchObject({ defaultRestS: 90 })
    await expect(pendingRowCount(db)).resolves.toBe(2)
  })

  it('stops at the batch limit', async () => {
    await repos.exercises.create(exercise)
    await repos.exercises.create(exercise)
    await expect(readPushBatch(db, 1)).resolves.toHaveLength(1)
  })

  it('keeps a change made while the push was on its way', async () => {
    const row = await repos.exercises.create(exercise)
    const batch = await readPushBatch(db, 200)
    tick()
    await repos.exercises.update(row.id, { defaultRestS: 60 })

    await settlePush(db, attempt(), batch, [{ status: 'applied' }])
    await expect(pendingRowCount(db)).resolves.toBe(1)
    const [next] = await readPushBatch(db, 200)
    expect(next?.row).toMatchObject({ defaultRestS: 60 })
  })

  it('takes rows rejected for good out of the outbox and keeps rows rejected for clock skew', async () => {
    const invalid = await repos.exercises.create(exercise)
    const ahead = await repos.exercises.create(exercise)
    await repos.exercises.create(exercise)
    const batch = await readPushBatch(db, 200)

    const { removed, rejected } = await settlePush(db, attempt(), batch, [
      { status: 'rejected', reason: 'invalid', issues: ['defaultRestS'] },
      { status: 'rejected', reason: 'clock_skew', issues: [] },
      { status: 'ignored' },
    ])
    expect(removed).toBe(2)
    expect(rejected.map((row) => row.rowId)).toEqual([invalid.id])
    expect((await readPushBatch(db, 200)).map((entry) => entry.rowId)).toEqual([ahead.id])
    expect(await db.exercises.get(invalid.id)).toBeDefined()
  })

  it('marks the rows the account holds with its user and leaves refused rows unmarked', async () => {
    const applied = await repos.exercises.create(exercise)
    const ignored = await repos.exercises.create(exercise)
    const refused = await repos.exercises.create(exercise)
    const ahead = await repos.exercises.create(exercise)
    const batch = await readPushBatch(db, 200)

    await settlePush(db, attempt(), batch, [
      { status: 'applied' },
      { status: 'ignored' },
      { status: 'rejected', reason: 'not_owned', issues: [] },
      { status: 'rejected', reason: 'clock_skew', issues: [] },
    ])
    const userIds = await Promise.all(
      [applied, ignored, refused, ahead].map(
        async (row) => (await db.exercises.get(row.id))?.userId,
      ),
    )
    expect(userIds).toEqual(['sub-1', 'sub-1', null, null])
    expect((await db.exercises.get(applied.id))?.updatedAt).toBe(applied.updatedAt)
    expect(await db.outbox.count()).toBe(1)
  })

  it('looks past a long run of changes to one row, and sends every row of a long queue', async () => {
    const often = await repos.exercises.create(exercise)
    const change = { table: 'exercises', rowId: often.id } as const
    await db.outbox.bulkAdd(Array.from({ length: syncConfig.outboxReadMax }, () => change))
    const behind = await repos.exercises.create(exercise)
    const batch = await readPushBatch(db, 200)
    expect(batch.map((entry) => entry.rowId)).toEqual([often.id, behind.id])

    const results = batch.map((): PushResult => ({ status: 'applied' }))
    await settlePush(db, attempt(), batch, results)
    expect(await db.outbox.count()).toBe(0)
  })

  it('reads only the start of a long queue for one batch', async () => {
    const row = await repos.exercises.create(exercise)
    const change = { table: 'exercises', rowId: row.id } as const
    const others = Array.from({ length: 5 * syncConfig.outboxReadMax }, (_, n) => ({
      ...row,
      id: `other-${String(n)}`,
    }))
    await db.exercises.bulkAdd(others)
    await db.outbox.bulkAdd([change, ...others.map(({ id }) => ({ ...change, rowId: id }))])
    let read = 0
    db.outbox.hook('reading', (entry) => {
      read += 1
      return entry
    })
    await expect(readPushBatch(db, 200)).resolves.toHaveLength(200)
    expect(read).toBe(syncConfig.outboxReadMax)
  })

  it('drops entries whose row is gone and fills the batch with the rows behind them', async () => {
    await db.outbox.add({ table: 'exercises', rowId: 'missing' })
    await expect(readPushBatch(db, 200)).resolves.toEqual([])
    await expect(db.outbox.count()).resolves.toBe(0)

    await db.outbox.add({ table: 'exercises', rowId: 'missing' })
    const row = await repos.exercises.create(exercise)
    expect((await readPushBatch(db, 1)).map((entry) => entry.rowId)).toEqual([row.id])
  })
})

describe('refused rows', () => {
  async function refuse(count = 1) {
    const rows = []
    for (let index = 0; index < count; index += 1) rows.push(await repos.exercises.create(exercise))
    const batch = await readPushBatch(db, count)
    await settlePush(
      db,
      attempt(),
      batch,
      batch.map(() => refusal),
    )
    return rows.map((row) => row.id)
  }
  const queuedIds = async () => (await readPushBatch(db, 200)).map((entry) => entry.rowId)

  it('count as waiting, once each, until the account holds them', async () => {
    const [id = ''] = await refuse()
    expect(await readBackupState(db)).toMatchObject({ queued: 0, pending: 1, refused: 1 })

    // An edit queues the row: it is the same waiting row, now about to be sent.
    tick()
    await repos.exercises.update(id, { defaultRestS: 60 })
    expect(await readBackupState(db)).toMatchObject({ queued: 1, pending: 1, refused: 0 })

    await settlePush(db, attempt(), await readPushBatch(db, 200), [{ status: 'applied' }])
    await expect(pendingRowCount(db)).resolves.toBe(0)
    await expect(db.refusedRows.count()).resolves.toBe(0)
  })

  // ROADMAP M2-15.
  it('say whether the account is full, until it takes the row', async () => {
    await refuse()
    expect(await readBackupState(db)).toMatchObject({ accountStop: null })
    await repos.exercises.create(exercise)
    const batch = await readPushBatch(db, 1)
    await settlePush(db, attempt(), batch, [
      { status: 'rejected', reason: 'account_full', issues: ['id'] },
    ])
    expect(await readBackupState(db)).toMatchObject({ accountStop: 'account_full', pending: 2 })

    // Due again, but no push has gone through: still full, queued only once.
    await requeueRefused(db, 'r2', clock)
    await requeueRefused(db, 'r2', clock)
    expect(await readBackupState(db)).toMatchObject({
      accountStop: 'account_full',
      pending: 2,
      queued: 2,
    })

    const due = await readPushBatch(db, 200)
    await settlePush(
      db,
      attempt(),
      due,
      due.map(() => ({ status: 'applied' })),
    )
    expect(await readBackupState(db)).toMatchObject({ accountStop: null, pending: 0 })
  })

  // ROADMAP M2-17.
  it('are sent again as soon as a paused account takes a change', async () => {
    const paused = {
      status: 'rejected' as const,
      reason: 'account_paused' as const,
      issues: ['id'],
    }
    const create = async () => (await repos.exercises.create(exercise)).id
    const first = await create()
    await settlePush(db, attempt(), await readPushBatch(db, 200), [paused])
    const second = await create()
    await settlePush(db, attempt(), await readPushBatch(db, 200), [paused])
    expect(await readBackupState(db)).toMatchObject({ accountStop: 'account_paused', queued: 0 })

    await create()
    await settlePush(db, attempt(), await readPushBatch(db, 200), [{ status: 'applied' }])
    expect((await queuedIds()).toSorted()).toEqual([first, second].toSorted())
  })

  it('follow the reason the account gives now', async () => {
    await repos.exercises.create(exercise)
    const refuseFor = async (reason: 'account_full' | 'account_paused') => {
      const batch = await readPushBatch(db, 200)
      const refusal = { status: 'rejected' as const, reason, issues: ['id'] }
      await settlePush(
        db,
        attempt(),
        batch,
        batch.map(() => refusal),
      )
    }
    await refuseFor('account_paused')
    await repos.exercises.create(exercise)
    await refuseFor('account_full')
    // The row refused while paused is tried again, and is now refused as full.
    expect(await readBackupState(db)).toMatchObject({ queued: 1 })
    await refuseFor('account_full')
    expect(await readBackupState(db)).toMatchObject({ accountStop: 'account_full', queued: 0 })
  })

  it('are sent again by the same release only after the wait', async () => {
    const [id = ''] = await refuse()
    const after = (ms: number) => new Date(clock.getTime() + ms)

    await requeueRefused(db, 'r1', after(syncConfig.resendRefusedAfterMs - 1))
    await expect(queuedIds()).resolves.toEqual([])
    await requeueRefused(db, 'r1', after(syncConfig.resendRefusedAfterMs))
    await expect(queuedIds()).resolves.toEqual([id])
    await expect(pendingRowCount(db)).resolves.toBe(1)
  })

  it('are sent again at once by another release, behind the changes waiting', async () => {
    const [id = ''] = await refuse()
    const waiting = await repos.exercises.create(exercise)

    await requeueRefused(db, 'r2', clock)
    await expect(queuedIds()).resolves.toEqual([waiting.id, id])
  })

  it('wait for a missing exercise only until the account takes one', async () => {
    const step = { table: 'exerciseBars', release: 'r1', refusedAt: clock.toISOString() } as const
    await db.refusedRows.bulkAdd([
      { ...step, rowId: 'bar', reason: 'unknown_exercise' },
      { ...step, rowId: 'other', reason: 'invalid' },
    ])
    await repos.exercises.create(exercise)
    await settlePush(db, attempt(), await readPushBatch(db, 200), [{ status: 'applied' }])
    expect((await db.outbox.toArray()).map((entry) => entry.rowId)).toEqual(['bar'])
    expect((await db.refusedRows.toArray()).map((row) => row.rowId)).toEqual(['other'])
  })

  it('are forgotten once the account sends a version as new or newer', async () => {
    const [id = ''] = await refuse()
    const pull = async (updatedAt: string) => {
      const row = { ...(await db.exercises.get(id)), userId: 'sub-1', updatedAt }
      await applyPulledPage(db, 'sub-1', [{ table: 'exercises', row }], 1)
      return pendingRowCount(db)
    }
    await expect(pull('2026-11-21T00:00:00.000Z')).resolves.toBe(1)
    await expect(pull('2026-11-23T00:00:00.000Z')).resolves.toBe(0)
  })

  it('are not recorded on a device cleared while the push was on its way', async () => {
    await repos.exercises.create(exercise)
    const batch = await readPushBatch(db, 200)
    await clearAllData(db)
    await settlePush(db, attempt(), batch, [refusal])
    await expect(pendingRowCount(db)).resolves.toBe(0)
  })
})

describe('pulled page', () => {
  it('applies newer rows without queueing them, keeps newer local ones, and stores the cursor', async () => {
    const local = await repos.exercises.create(exercise)
    await db.outbox.clear()
    const remoteId = '019ab000-0000-7000-8000-000000000001'
    const remote = { ...local, id: remoteId, userId: 'sub-1', nameZh: '远程' }
    const older = { ...local, userId: 'sub-1', nameZh: '旧', updatedAt: '2026-11-21T00:00:00.000Z' }

    const invalid = await applyPulledPage(
      db,
      'sub-1',
      [
        { table: 'exercises', row: remote },
        { table: 'exercises', row: older },
        { table: 'exercises', row: { id: 'bad' } },
      ],
      7,
    )
    expect(invalid).toHaveLength(1)
    expect(await db.exercises.get(remoteId)).toMatchObject({ nameZh: '远程' })
    expect(await db.exercises.get(local.id)).toMatchObject({ nameZh: '上斜哑铃卧推' })
    await expect(db.outbox.count()).resolves.toBe(0)
    await expect(readCursor(db, 'sub-1')).resolves.toBe(7)
  })

  it('replaces a local row with a later version', async () => {
    const local = await repos.exercises.create(exercise)
    const later = { ...local, userId: 'sub-1', nameZh: '新', updatedAt: '2026-11-22T07:00:00.000Z' }

    await applyPulledPage(db, 'sub-1', [{ table: 'exercises', row: later }], 1)
    expect(await db.exercises.get(local.id)).toMatchObject({ nameZh: '新' })
  })

  it('stores a plateau analysis the server wrote, without queueing it', async () => {
    const at = '2026-11-22T07:00:00.000Z'
    const row = {
      id: '019ab000-0000-7000-8000-000000000003',
      userId: 'sub-1',
      createdAt: at,
      updatedAt: at,
      deletedAt: null,
      exerciseId: '00000000-0000-7000-8000-000000000001',
      bestDate: '2026-11-04',
      localDate: '2026-11-22',
      snapshot: {
        exerciseId: '00000000-0000-7000-8000-000000000001',
        bestDate: '2026-11-04',
        measure: 'e1rm',
        advice: 'moreSets',
        adviceReason: null,
        muscle: 'chest',
        zones: { chest: 'low' },
        phase: null,
        facts: { weeks_flat: { value: 2, unit: 'weeks' } },
      },
      analysis: null,
      model: null,
      promptVersion: null,
    }
    const invalid = await applyPulledPage(db, 'sub-1', [{ table: 'plateauAnalyses', row }], 3)
    expect(invalid).toEqual([])
    expect(await db.plateauAnalyses.get(row.id)).toEqual(row)
    await expect(db.outbox.count()).resolves.toBe(0)
  })

  it('stores a weekly report the server wrote, without queueing it', async () => {
    const at = '2026-11-30T00:00:00.000Z'
    const row = {
      id: '019ab000-0000-7000-8000-000000000004',
      userId: 'sub-1',
      createdAt: at,
      updatedAt: at,
      deletedAt: null,
      weekStart: '2026-11-23',
      snapshot: {
        weekStart: '2026-11-23',
        weekEnd: '2026-11-29',
        phase: 'bulk',
        zones: { chest: 'target' },
        facts: { workouts: { value: 3, unit: 'workouts' } },
      },
      report: null,
      model: null,
      promptVersion: null,
    }
    const invalid = await applyPulledPage(db, 'sub-1', [{ table: 'weeklySummaries', row }], 4)
    expect(invalid).toEqual([])
    expect(await db.weeklySummaries.get(row.id)).toEqual(row)
    await expect(db.outbox.count()).resolves.toBe(0)
  })

  it('starts from the beginning for another account', async () => {
    await applyPulledPage(db, 'sub-1', [], 9)
    await expect(readCursor(db, 'sub-2')).resolves.toBe(0)
  })

  it('writes nothing once the account has signed out', async () => {
    const local = await repos.exercises.create(exercise)
    await db.settings.delete('authSession')

    await expect(
      applyPulledPage(
        db,
        'sub-1',
        [{ table: 'exercises', row: { ...local, id: '019ab000-0000-7000-8000-000000000002' } }],
        3,
      ),
    ).rejects.toThrow('no longer signed in')
    await expect(db.exercises.count()).resolves.toBe(1)
    await expect(readCursor(db, 'sub-1')).resolves.toBe(0)
  })
})
