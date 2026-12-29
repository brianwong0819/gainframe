import { aiAccessSchema } from '@gainframe/shared'

import type { ApiClient } from '../../api/client'
import { saveAiAccess } from '../../db/ai-access'
import { loadSession } from '../../db/auth-session'
import type { GainframeDb } from '../../db/schema'

// Raised when a request for access starts and when it ends: a read that overlaps
// one may have been answered before it, and must not undo what it stored.
let asks = 0

/** Reads the user's access from the server (GET) or asks for it (POST), and keeps the answer. */
export async function syncAiAccess(
  db: GainframeDb,
  api: Pick<ApiClient, 'request'>,
  method: 'GET' | 'POST',
): Promise<void> {
  const session = await loadSession(db)
  if (session === null) return
  const path = '/api/ai-access'
  if (method === 'GET') {
    const before = asks
    const access = await api.request(aiAccessSchema, { method, path })
    if (asks === before) await saveAiAccess(db, session.userId, access)
    return
  }
  asks += 1
  try {
    // The function URL's origin access control wants the hash of a body (ADR-0002).
    const access = await api.request(aiAccessSchema, { method, path, body: {} })
    await saveAiAccess(db, session.userId, access)
  } finally {
    asks += 1
  }
}
