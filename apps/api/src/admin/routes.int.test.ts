import { randomUUID } from 'node:crypto'

import { type AdminChange, adminOverviewSchema, syncConfig } from '@gainframe/shared'
import { eq } from 'drizzle-orm'
import { afterAll, describe, expect, it } from 'vitest'
import { z } from 'zod'

import { createDatabase, createPool } from '../db/client.ts'
import { aiUsage, syncState } from '../db/schema.ts'
import { parseDatabaseUrl } from '../env.ts'
import { createLogger } from '../log.ts'
import { createAdminApp } from './app.ts'
import type { DirectoryUser } from './directory.ts'

const lines: string[] = []
const log = createLogger({ release: 'test', write: (line) => lines.push(line) })
const pool = createPool(parseDatabaseUrl(process.env), log)
const db = createDatabase(pool)
const NOW = new Date('2026-12-20T12:00:00.000Z')

const users: DirectoryUser[] = []
const members = new Set<string>()
const app = createAdminApp({
  log,
  // The sign-in is tested with real tokens in app.test.ts.
  requireAdmin: (_c, next) => next(),
  db,
  directory: {
    listUsers: () => Promise.resolve(users),
    findUser: (id) => Promise.resolve(users.find((user) => user.id === id) ?? null),
    aiMembers: () => Promise.resolve(members),
    setAiAllowed: (username, allowed) => {
      const id = users.find((user) => user.username === username)?.id ?? ''
      if (allowed) members.add(id)
      else members.delete(id)
      return Promise.resolve()
    },
  },
  readTraffic: (now) => Promise.resolve({ requests: [{ at: now, count: 9 }], errors: [] }),
  now: () => NOW,
})

afterAll(async () => {
  await pool.end()
})

function newUser(): DirectoryUser {
  // Shaped like Cognito's `sub`, whose fourth group need not start with 8 to b.
  const id = randomUUID().replace(/-[89ab](?=\w{3}-\w{12}$)/, '-5')
  const user = {
    id,
    username: `name-of-${id}`,
    email: `${id}@example.com`,
    joinedAt: '2026-12-01T00:00:00.000Z',
  }
  users.push(user)
  return user
}

const patch = (id: string, body: unknown) =>
  app.request(`/api/admin/accounts/${id}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })

async function change({ id }: DirectoryUser, body: AdminChange) {
  expect((await patch(id, body)).status).toBe(204)
}

async function overview() {
  const response = await app.request('/api/admin/overview')
  expect(response.status).toBe(200)
  return adminOverviewSchema.parse(await response.json())
}

async function account({ id }: DirectoryUser) {
  return (await overview()).accounts.find((item) => item.id === id)
}

const stateOf = async ({ id }: DirectoryUser) =>
  (await db.select().from(syncState).where(eq(syncState.userId, id)))[0]

describe('GET /api/admin/overview', () => {
  it('shows an account that never backed up with the defaults', async () => {
    const user = newUser()
    expect(await account(user)).toEqual({
      id: user.id,
      email: user.email,
      joinedAt: user.joinedAt,
      lastSeenAt: null,
      storedBytes: 0,
      limitMb: syncConfig.accountMbMax,
      backupPaused: false,
      aiAllowed: false,
      aiRequestedAt: null,
      ai: { calls: 0, costMicroUsd: 0 },
    })
  })

  it('shows size, last use and the AI use of this month only, the last used account first', async () => {
    const user = newUser()
    await db
      .insert(syncState)
      .values({ userId: user.id, storedBytes: 1234, lastSeenAt: NOW.toISOString() })
    const usage = { userId: user.id, calls: 2, costMicroUsd: 400 }
    const before = (await overview()).ai
    await db.insert(aiUsage).values([
      { ...usage, day: '2026-11-30', feature: 'vision' },
      { ...usage, day: '2026-12-01', feature: 'vision' },
      { ...usage, day: '2026-12-20', feature: 'coach' },
    ])
    const { accounts, ai, databaseBytes, days } = await overview()
    expect(accounts[0]).toMatchObject({
      id: user.id,
      storedBytes: 1234,
      lastSeenAt: NOW.toISOString(),
      ai: { calls: 4, costMicroUsd: 800 },
    })
    expect(ai.calls).toBeGreaterThanOrEqual(before.calls + 4)
    expect(databaseBytes).toBeGreaterThan(0)
    expect(days.at(-1)).toEqual({ date: '2026-12-20', requests: 9, errors: 0 })
  })
})

describe('PATCH /api/admin/accounts/:id', () => {
  it('changes one account and no other', async () => {
    const user = newUser()
    const other = newUser()
    await change(user, { aiAllowed: true })
    await change(user, { limitMb: 100 })
    await change(user, { backupPaused: true })
    expect(await account(user)).toMatchObject({
      aiAllowed: true,
      limitMb: 100,
      backupPaused: true,
    })
    expect(await account(other)).toMatchObject({
      aiAllowed: false,
      limitMb: syncConfig.accountMbMax,
      backupPaused: false,
    })

    await change(user, { aiAllowed: false })
    await change(user, { limitMb: 50 })
    await change(user, { backupPaused: false })
    expect(await account(user)).toMatchObject({
      aiAllowed: false,
      limitMb: 50,
      backupPaused: false,
    })
    // The default is stored as null, so the account follows a later default.
    expect(await stateOf(user)).toMatchObject({ limitMb: null, serverVersion: 0, storedBytes: 0 })
  })

  it('shows a request for AI until it is approved or declined', async () => {
    const at = NOW.toISOString()
    const ask = (user: DirectoryUser) =>
      db.insert(syncState).values({ userId: user.id, aiRequestedAt: at })
    const [approved, declined] = [newUser(), newUser()]
    await ask(approved)
    await ask(declined)
    expect(await account(approved)).toMatchObject({ aiAllowed: false, aiRequestedAt: at })

    await change(approved, { aiAllowed: true })
    expect(await account(approved)).toMatchObject({ aiAllowed: true, aiRequestedAt: null })
    expect(await stateOf(approved)).toMatchObject({ aiRequestedAt: null, aiDeclinedAt: null })
    expect(await account(declined)).toMatchObject({ aiRequestedAt: at })

    await change(declined, { aiRequest: 'declined' })
    expect(await account(declined)).toMatchObject({ aiAllowed: false, aiRequestedAt: null })
    expect(await stateOf(declined)).toMatchObject({ aiRequestedAt: null, aiDeclinedAt: at })
  })

  it('leaves what sync counts on alone', async () => {
    const user = newUser()
    await db.insert(syncState).values({ userId: user.id, serverVersion: 7, storedBytes: 900 })
    await change(user, { limitMb: 200 })
    await change(user, { backupPaused: true })
    expect(await stateOf(user)).toMatchObject({
      serverVersion: 7,
      storedBytes: 900,
      limitMb: 200,
      backupPausedAt: NOW.toISOString(),
    })
  })

  it('refuses an account that does not exist, and a change it does not know', async () => {
    expect((await patch(randomUUID(), { backupPaused: true })).status).toBe(404)
    const { id } = newUser()
    for (const body of [
      {},
      { limitMb: 70 },
      { storedBytes: 0 },
      { limitMb: 50, aiAllowed: true },
    ]) {
      expect((await patch(id, body)).status).toBe(400)
    }
    expect((await patch('x" or sub ^= "', { backupPaused: true })).status).toBe(400)
  })

  it('logs the change with the account ID and never the email', async () => {
    const user = newUser()
    await change(user, { limitMb: 100 })
    const written = z
      .record(z.string(), z.unknown())
      .array()
      .parse(lines.map((line) => JSON.parse(line) as unknown))
    expect(written).toContainEqual(
      expect.objectContaining({ msg: 'admin change', account: user.id, limitMb: 100 }),
    )
    expect(lines.join('\n')).not.toContain('@example.com')
  })
})
