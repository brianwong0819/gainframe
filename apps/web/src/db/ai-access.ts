import { type AiAccess, aiAccessSchema } from '@gainframe/shared'
import { z } from 'zod'

import { tokenAllowsAi } from '../auth/groups'

import { loadSession } from './auth-session'
import type { GainframeDb } from './schema'

const KEY = 'aiAccess'
const storedSchema = z.object({ userId: z.string(), access: aiAccessSchema })

/** Whether this device's user may use AI, as the server last said (M6-08). */
export type DeviceAiAccess = AiAccess | { state: 'signedOut' }

// Until the server has answered once for the account on this device, the access
// token's groups stand in, so a member's screens do not change just after a
// sign-in. They only choose what to show: the API checks every AI request.
export async function loadAiAccess(db: GainframeDb): Promise<DeviceAiAccess> {
  const session = await loadSession(db)
  if (session === null) return { state: 'signedOut' }
  const setting = await db.settings.get(KEY)
  if (setting !== undefined) {
    const stored = storedSchema.safeParse(JSON.parse(setting.value))
    if (stored.success && stored.data.userId === session.userId) return stored.data.access
  }
  return { state: tokenAllowsAi(session.accessToken) ? 'allowed' : 'none' }
}

/** Keeps the server's answer for `userId`, unless that account has left the device since. */
export async function saveAiAccess(
  db: GainframeDb,
  userId: string,
  access: AiAccess,
): Promise<void> {
  await db.transaction('rw', db.settings, async () => {
    if ((await loadSession(db))?.userId !== userId) return
    await db.settings.put({ key: KEY, value: JSON.stringify({ userId, access }) })
  })
}
