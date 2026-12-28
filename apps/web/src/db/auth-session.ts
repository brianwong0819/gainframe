import { type AuthSession, authSessionSchema } from '../auth/session'

import type { DeviceSetting, GainframeDb } from './schema'

const KEY = 'authSession'

// The session as stored, or null when signed out or when the stored value no
// longer matches the schema (then the user signs in again).
export async function loadSession(db: GainframeDb): Promise<AuthSession | null> {
  return parseSession(await db.settings.get(KEY))
}

// For a live query that reads the setting together with other tables.
export function parseSession(setting: DeviceSetting | undefined): AuthSession | null {
  if (setting === undefined) return null
  try {
    const result = authSessionSchema.safeParse(JSON.parse(setting.value))
    return result.success ? result.data : null
  } catch {
    return null
  }
}

/**
 * Stores the session of a finished sign-in. False, with nothing stored, when
 * the device still belongs to another account whose session expired: its
 * records would show to, and its unsent changes be backed up into, the account
 * that signed in. Signing out empties the device first.
 */
export async function joinAccount(db: GainframeDb, session: AuthSession): Promise<boolean> {
  return db.transaction('rw', db.settings, async () => {
    const stored = await loadSession(db)
    if (stored !== null && stored.userId !== session.userId) return false
    await saveSession(db, session)
    return true
  })
}

export async function saveSession(db: GainframeDb, session: AuthSession): Promise<void> {
  await db.settings.put({ key: KEY, value: JSON.stringify(authSessionSchema.parse(session)) })
}
