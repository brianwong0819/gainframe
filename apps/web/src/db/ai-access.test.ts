import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { AuthSession } from '../auth/session'

import { loadAiAccess, saveAiAccess } from './ai-access'
import { saveSession } from './auth-session'
import { GainframeDb } from './schema'

let db: GainframeDb

beforeEach(() => {
  db = new GainframeDb('test', { indexedDB: new IDBFactory(), IDBKeyRange })
})

afterEach(() => {
  db.close()
})

const tokenOf = (groups: string[]) =>
  `header.${btoa(JSON.stringify({ 'cognito:groups': groups }))}.signature`
const session = (userId: string, groups: string[] = []): AuthSession => ({
  userId,
  email: 'someone@example.com',
  accessToken: tokenOf(groups),
  accessExpiresAt: '2026-12-29T07:00:00.000Z',
  refreshToken: 'refresh',
  expired: false,
  method: 'email',
})

describe('AI access on the device', () => {
  it('goes by the token until the server has answered, then by the answer', async () => {
    expect(await loadAiAccess(db)).toEqual({ state: 'signedOut' })
    await saveSession(db, session('a', ['ai']))
    expect(await loadAiAccess(db)).toEqual({ state: 'allowed' })
    await saveAiAccess(db, 'a', { state: 'none' })
    expect(await loadAiAccess(db)).toEqual({ state: 'none' })
  })

  it('never uses the answer given to another account', async () => {
    await saveSession(db, session('a'))
    await saveAiAccess(db, 'a', { state: 'allowed' })
    await saveSession(db, session('b'))
    expect(await loadAiAccess(db)).toEqual({ state: 'none' })
    await saveAiAccess(db, 'a', { state: 'allowed' })
    expect(await loadAiAccess(db)).toEqual({ state: 'none' })
  })
})
