// The app's one sync engine and what starts it: the app opening, a connection
// returning, the app coming back to the foreground, a sign-in, and each change
// written to the outbox (after a short delay, so a burst of sets goes in one
// push). Null in a build without sign-in. After each successful run the
// recorded errors go to the API too (diagnostics/error-reports.ts), and the
// work that waited for a connection is done (features/account/backup-on-launch.tsx).
import { syncConfig } from '@gainframe/shared'
import { liveQuery } from 'dexie'

import { type ApiClient, ApiRequestError, createApiClient, NotSignedInError } from '../api/client'
import { readAuthConfig } from '../auth/config'
import { db } from '../db/client'
import { isAccountStop, readBackupState } from '../db/sync'
import { sendErrorReports } from '../diagnostics/error-reports'
import { reportError } from '../diagnostics/report'
import { release } from '../release'

import { createSyncEngine } from './engine'

const config = readAuthConfig()

// The one API client, null in a build without sign-in.
export const api =
  config === null
    ? null
    : createApiClient({
        db,
        config,
        onFailure: (message) => {
          reportError('api', message)
        },
      })

export const backup =
  api === null
    ? null
    : createSyncEngine({
        db,
        api,
        release,
        isOnline: () => navigator.onLine,
        onRejected: (rows) => {
          // One entry for a full or paused account: every change from then on is refused.
          const others = rows.filter(({ result }) => !isAccountStop(result.reason))
          const stop = rows.map(({ result }) => result.reason).find(isAccountStop)
          if (stop !== undefined) {
            const count = String(rows.length - others.length)
            reportError('api', `sync push rejected ${count} rows: ${stop}`)
          }
          for (const { table, rowId, result } of others) {
            reportError(
              'api',
              `sync push rejected ${table} ${rowId}: ${result.reason} ${result.issues.join(', ')}`,
            )
          }
        },
        onUnreadable: (rows) => {
          reportError(
            'api',
            `sync pull skipped ${String(rows.length)} rows that failed their schema`,
          )
        },
        onUnexpected: (error) => {
          reportError('api', error)
        },
      })

// Starts the triggers; returns a function that stops them. `afterBackup` runs
// after each successful run, one at a time: work of a feature that needed the
// connection and session the run has just proved.
export function startBackup(afterBackup: (api: ApiClient) => Promise<unknown>): () => void {
  const engine = backup
  if (engine === null || api === null) return () => undefined
  const run = () => void engine.run()
  const onVisible = () => {
    if (document.visibilityState === 'visible') run()
  }
  let pushTimer: ReturnType<typeof setTimeout> | undefined
  let last: { account: string; queued: number } | null = null
  // Fires once on subscribe, which is the run at launch. A token refresh also
  // rewrites the session and a push empties the outbox, so only a change of
  // account or expiry, or a new outbox entry, starts a run.
  const changes = liveQuery(async () => {
    const { session, queued } = await readBackupState(db)
    return {
      account: session === null ? '' : `${session.userId} ${String(session.expired)}`,
      queued,
    }
  }).subscribe((next) => {
    const accountChanged = last?.account !== next.account
    const added = last !== null && next.queued > last.queued
    last = next
    if (accountChanged) {
      clearTimeout(pushTimer)
      run()
    } else if (added) {
      clearTimeout(pushTimer)
      pushTimer = setTimeout(run, syncConfig.pushDelayMs)
    }
  })
  // One report at a time; entries a failed report did not send go with the
  // next successful run.
  let reporting = false
  const stopReports = engine.subscribe(() => {
    if (engine.getStatus().phase !== 'idle' || reporting) return
    reporting = true
    sendErrorReports(db, api)
      .catch((error: unknown) => {
        // Offline and error statuses are expected or recorded already, and
        // reportError leaves out a lost connection.
        const expected = error instanceof ApiRequestError || error instanceof NotSignedInError
        if (navigator.onLine && !expected) reportError('api', error)
      })
      .finally(() => {
        reporting = false
      })
  })
  // The feature deals with the problems it expects, so any error is recorded.
  let following = false
  const stopFollowing = engine.subscribe(() => {
    if (engine.getStatus().phase !== 'idle' || following) return
    following = true
    afterBackup(api)
      .catch((error: unknown) => {
        reportError('api', error)
      })
      .finally(() => {
        following = false
      })
  })
  window.addEventListener('online', run)
  document.addEventListener('visibilitychange', onVisible)
  return () => {
    clearTimeout(pushTimer)
    changes.unsubscribe()
    stopReports()
    stopFollowing()
    window.removeEventListener('online', run)
    document.removeEventListener('visibilitychange', onVisible)
  }
}
