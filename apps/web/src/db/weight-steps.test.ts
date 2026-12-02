import { weightStepFor } from '@gainframe/shared'
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { clearAllData } from './clear'
import { createRepositories } from './repositories'
import { GainframeDb } from './schema'
import { applyPulledPage } from './sync'
import { createWeightStepStore } from './weight-steps'

const SESSION = {
  userId: 'sub-1',
  email: 'someone@example.com',
  accessToken: 'access',
  accessExpiresAt: '2026-12-01T11:00:00.000Z',
  refreshToken: 'refresh',
  expired: false,
  method: 'email',
}

let db: GainframeDb
let clock: Date
let steps: ReturnType<typeof createWeightStepStore>

beforeEach(() => {
  db = new GainframeDb('test', { indexedDB: new IDBFactory(), IDBKeyRange })
  clock = new Date('2026-12-01T10:00:00.000Z')
  steps = createWeightStepStore(
    db,
    createRepositories(db, () => clock),
  )
})

afterEach(() => {
  db.close()
})

describe('weight steps', () => {
  it('uses the defaults until a step is set, then that step for its equipment and unit', async () => {
    expect(weightStepFor('dumbbell', 'kg', await steps.all())).toBe(2)
    await steps.set('dumbbell', 'kg', 2.5)
    const custom = await steps.all()
    expect(weightStepFor('dumbbell', 'kg', custom)).toBe(2.5)
    expect(weightStepFor('dumbbell', 'lb', custom)).toBe(5)
    expect(weightStepFor('barbell', 'kg', custom)).toBe(2.5)
  })

  it('updates the one row for an equipment and unit, and queues each change for backup', async () => {
    await steps.set('dumbbell', 'kg', 2.5)
    await steps.set('dumbbell', 'kg', 2.5)
    clock = new Date('2026-12-01T10:01:00.000Z')
    await steps.set('dumbbell', 'kg', 1)
    expect(await db.weightSteps.count()).toBe(1)
    expect(await db.outbox.count()).toBe(2)
    expect((await steps.all()).kg.dumbbell).toBe(1)
  })

  it('comes back after the device is cleared and downloads the account again', async () => {
    await steps.set('dumbbell', 'kg', 2.5)
    const saved = await db.weightSteps.toArray()
    await clearAllData(db)
    await db.settings.put({ key: 'authSession', value: JSON.stringify(SESSION) })
    expect(await steps.all()).toEqual({ kg: {}, lb: {} })

    await applyPulledPage(
      db,
      'sub-1',
      saved.map((row) => ({ table: 'weightSteps' as const, row: { ...row, userId: 'sub-1' } })),
      1,
    )
    expect((await steps.all()).kg.dumbbell).toBe(2.5)
  })
})
