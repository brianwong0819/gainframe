'use client'

import { useEffect } from 'react'

import { ApiRequestError, NotSignedInError } from '@/api/client'
import { loadSession } from '@/db/auth-session'
import { db } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'
import { reportError } from '@/diagnostics/report'
import { api } from '@/sync/backup'

import { syncAiAccess } from './server'

const readUser = async () => (await loadSession(db))?.userId ?? null

function refresh() {
  if (api === null || document.visibilityState !== 'visible' || !navigator.onLine) return
  syncAiAccess(db, api, 'GET').catch((error: unknown) => {
    // The API client has recorded an error status; an ended session shows on Today.
    if (error instanceof ApiRequestError || error instanceof NotSignedInError) return
    reportError('api', error)
  })
}

// Asks the server for the user's AI access when the app opens, returns to the
// foreground or goes online, and after a sign-in, so what the owner changed
// shows from the next opening on (M6-09).
export function AiAccessOnLaunch() {
  const user = useLiveQuery(readUser)
  useEffect(() => {
    if (user === null || user === undefined) return
    refresh()
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('online', refresh)
    return () => {
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('online', refresh)
    }
  }, [user])
  return null
}
