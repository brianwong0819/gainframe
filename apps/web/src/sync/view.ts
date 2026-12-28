// What the backup status shows ("Accounts and backup" in docs/design/accounts.md),
// derived from the engine's status and what the device holds.
import { syncConfig } from '@gainframe/shared'

import type { AccountStop } from '../db/sync'

import type { SyncStatus } from './engine'

// signedOut: no icon. ok, busy, offline, retry, refused: the icon and its
// sheet; `refused` when all that is left waiting is what the server refused.
// full: the account has no room for more; it stays while new changes are tried.
// paused: the owner of the app paused the account's backup; it stays likewise.
// expired, update, full, paused: also a card that leads Today; so does `retry` once
// it has failed for longer than `syncConfig.needsUserAfterMs`.
export type BackupState =
  | 'signedOut'
  | 'ok'
  | 'busy'
  | 'offline'
  | 'retry'
  | 'refused'
  | 'full'
  | 'paused'
  | 'expired'
  | 'update'

export interface BackupView {
  state: BackupState
  // Whether Today shows a card asking the user to act.
  needsUser: boolean
}

interface BackupInputs {
  status: SyncStatus
  session: { expired: boolean } | null
  pending: number
  // Those of `pending` that no push is about to send (`readBackupState`).
  refused: number
  accountStop: AccountStop | null
  online: boolean
  now: Date
}

export function backupView({
  status,
  session,
  pending,
  refused,
  accountStop,
  online,
  now,
}: BackupInputs): BackupView {
  if (session === null) return { state: 'signedOut', needsUser: false }
  if (session.expired || status.phase === 'needsSignIn')
    return { state: 'expired', needsUser: true }
  if (status.phase === 'updateRequired') return { state: 'update', needsUser: true }
  if (accountStop !== null)
    return { state: accountStop === 'account_paused' ? 'paused' : 'full', needsUser: true }
  if (status.phase === 'syncing') return { state: 'busy', needsUser: false }
  if (!online || status.phase === 'offline') return { state: 'offline', needsUser: false }
  if (status.phase === 'failed') {
    const since = status.failingSince === null ? now.getTime() : Date.parse(status.failingSince)
    return { state: 'retry', needsUser: now.getTime() - since >= syncConfig.needsUserAfterMs }
  }
  // Idle, or not run yet: changes waiting are about to go.
  if (pending > refused) return { state: 'busy', needsUser: false }
  return { state: refused > 0 ? 'refused' : 'ok', needsUser: false }
}

// What "Data and backup" may say about the records on this device (M2-12).
// `sample` wins over everything: the sample is never backed up. `never`: signed
// in, but no backup has finished here yet, so nothing can be promised about
// the account.
type BackupStanding = 'sample' | 'signedOut' | 'never' | 'waiting' | 'backedUp'

export function backupStanding({
  sample,
  signedIn,
  pending,
  lastSyncAt,
}: {
  sample: boolean
  signedIn: boolean
  pending: number
  lastSyncAt: string | null
}): BackupStanding {
  if (sample) return 'sample'
  if (!signedIn) return 'signedOut'
  if (lastSyncAt === null) return 'never'
  return pending > 0 ? 'waiting' : 'backedUp'
}
