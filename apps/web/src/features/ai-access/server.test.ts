import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { expect, it } from 'vitest'

import { loadAiAccess } from '../../db/ai-access'
import { saveSession } from '../../db/auth-session'
import { GainframeDb } from '../../db/schema'

import { syncAiAccess } from './server'

it('keeps a request whatever a read that overlaps it answers', async () => {
  const db = new GainframeDb('test', { indexedDB: new IDBFactory(), IDBKeyRange })
  await saveSession(db, {
    userId: 'a',
    email: 'someone@example.com',
    accessToken: 'access',
    accessExpiresAt: '2026-12-29T07:00:00.000Z',
    refreshToken: 'refresh',
    expired: false,
    method: 'email',
  })
  const early = Promise.withResolvers<unknown>()
  const requested = { state: 'requested', requestedAt: '2026-12-29T06:00:00.000Z' }
  const api = (answer: unknown): Parameters<typeof syncAiAccess>[1] => ({
    request: async (schema) => schema.parse(await answer),
  })
  const asked = Promise.withResolvers<unknown>()
  const before = syncAiAccess(db, api(early.promise), 'GET')
  const ask = syncAiAccess(db, api(asked.promise), 'POST')
  // The app came back to the foreground meanwhile.
  const during = syncAiAccess(db, api(early.promise), 'GET')
  asked.resolve(requested)
  await ask
  early.resolve({ state: 'none' })
  await Promise.all([before, during])
  expect(await loadAiAccess(db)).toEqual(requested)
  db.close()
})
