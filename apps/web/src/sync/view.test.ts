import { describe, expect, it } from 'vitest'

import type { SyncPhase } from './engine'
import { backupStanding, backupView } from './view'

const now = new Date('2026-11-22T12:00:00.000Z')
const signedIn = { expired: false }

function view(phase: SyncPhase, overrides: Partial<Parameters<typeof backupView>[0]> = {}) {
  return backupView({
    status: { phase, failingSince: null },
    session: signedIn,
    pending: 0,
    refused: 0,
    accountStop: null,
    online: true,
    now,
    ...overrides,
  })
}

describe('backup view', () => {
  it('shows nothing signed out', () => {
    expect(view('idle', { session: null })).toEqual({ state: 'signedOut', needsUser: false })
  })

  it('asks for a new sign-in or an update, whatever else is going on', () => {
    expect(view('syncing', { session: { expired: true } })).toEqual({
      state: 'expired',
      needsUser: true,
    })
    expect(view('needsSignIn')).toEqual({ state: 'expired', needsUser: true })
    expect(view('updateRequired')).toEqual({ state: 'update', needsUser: true })
  })

  it('treats offline as ordinary', () => {
    expect(view('idle', { online: false, pending: 3 })).toEqual({
      state: 'offline',
      needsUser: false,
    })
    expect(view('offline')).toEqual({ state: 'offline', needsUser: false })
  })

  it('needs the user once a failure has lasted a day', () => {
    const failing = (since: string) =>
      view('failed', { status: { phase: 'failed', failingSince: since } })
    expect(failing('2026-11-22T00:00:00.000Z')).toEqual({ state: 'retry', needsUser: false })
    expect(failing('2026-11-21T12:00:00.000Z')).toEqual({ state: 'retry', needsUser: true })
  })

  it('is backed up only with nothing waiting', () => {
    expect(view('idle').state).toBe('ok')
    expect(view('idle', { pending: 2 }).state).toBe('busy')
    expect(view('signedOut', { pending: 2 }).state).toBe('busy')
    expect(view('syncing').state).toBe('busy')
  })

  it('names refused changes once nothing else is waiting', () => {
    expect(view('idle', { pending: 2, refused: 2 })).toEqual({ state: 'refused', needsUser: false })
    expect(view('idle', { pending: 3, refused: 2 }).state).toBe('busy')
    expect(view('offline', { pending: 2, refused: 2 }).state).toBe('offline')
  })
})

// ROADMAP M2-15.
describe('a full account', () => {
  const full = { pending: 2, refused: 2, accountStop: 'account_full' as const }

  it('needs the user, and stays while new changes are tried', () => {
    for (const phase of ['idle', 'syncing', 'offline'] as const) {
      expect(view(phase, full)).toEqual({ state: 'full', needsUser: true })
    }
    expect(view('idle', { ...full, pending: 3 }).state).toBe('full')
  })

  it('is told apart from a paused one', () => {
    const paused = { ...full, accountStop: 'account_paused' as const }
    expect(view('idle', paused)).toEqual({ state: 'paused', needsUser: true })
  })

  it('gives way to a new sign-in and an update', () => {
    expect(view('needsSignIn', full).state).toBe('expired')
    expect(view('updateRequired', full).state).toBe('update')
    expect(view('idle', { ...full, session: null }).state).toBe('signedOut')
  })
})

describe('backup standing', () => {
  const synced = { sample: false, signedIn: true, pending: 0, lastSyncAt: now.toISOString() }

  it('says backed up only after a finished backup with nothing waiting', () => {
    expect(backupStanding(synced)).toBe('backedUp')
    expect(backupStanding({ ...synced, pending: 2 })).toBe('waiting')
    expect(backupStanding({ ...synced, lastSyncAt: null })).toBe('never')
    expect(backupStanding({ ...synced, pending: 2, lastSyncAt: null })).toBe('never')
    expect(backupStanding({ ...synced, signedIn: false })).toBe('signedOut')
  })

  it('never calls the sample backed up', () => {
    expect(backupStanding({ ...synced, sample: true })).toBe('sample')
    expect(backupStanding({ ...synced, sample: true, signedIn: false })).toBe('sample')
  })
})
