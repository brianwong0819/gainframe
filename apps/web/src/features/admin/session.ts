// The admin account's sign-in (ADR-0013): a full-page redirect with PKCE, like
// the app's own (`src/auth/sign-in.ts`), but apart from it. The session is kept on
// the device, so the page opens signed in. It ends at sign-out, or when Cognito
// stops renewing it (`refresh_token_validity` in infra/modules/admin).
import { z } from 'zod'

import type { AuthConfig } from '@/auth/config'
import { codeChallenge, randomToken } from '@/auth/pkce'
import { needsRefresh, refreshSession, SessionExpiredError } from '@/auth/refresh'
import { revokeRefreshToken } from '@/auth/sign-out'

const PENDING_KEY = 'gainframe.admin.pending'
const SESSION_KEY = 'gainframe.admin.session'
const TOKEN_TIMEOUT_MS = 30 * 1000

const pendingSchema = z.object({ state: z.string(), verifier: z.string() })
const sessionSchema = z.object({
  accessToken: z.string().min(1),
  accessExpiresAt: z.iso.datetime(),
  refreshToken: z.string().min(1),
})
const tokenResponseSchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1),
  expires_in: z.number().positive(),
})

function readStored<T>(storage: Storage, key: string, schema: z.ZodType<T>): T | null {
  const raw = storage.getItem(key)
  if (raw === null) return null
  try {
    return schema.safeParse(JSON.parse(raw)).data ?? null
  } catch {
    return null
  }
}

const redirectUri = () => `${window.location.origin}/admin`

const readSession = () => readStored(localStorage, SESSION_KEY, sessionSchema)

/** Whether someone signed in on this device; the session may have ended since. */
export const hasSession = (): boolean => readSession() !== null

/**
 * An access token to call the API with, or null when the session has ended.
 * Renewed when it is about to expire, or when the API refused it (`refused`),
 * as it does when this device's clock is behind. Throws when it cannot be
 * renewed right now.
 */
export async function accessToken(
  config: AuthConfig | null,
  { refused, now = new Date() }: { refused?: string; now?: Date } = {},
): Promise<string | null> {
  const session = readSession()
  if (session === null) return null
  if (session.accessToken !== refused && !needsRefresh(session, now)) return session.accessToken
  // Another tab may have signed out, or in again, while the answer was on its way.
  const isCurrent = () => readSession()?.refreshToken === session.refreshToken
  try {
    if (config === null) throw new SessionExpiredError()
    const renewed = await refreshSession(
      config,
      session,
      now,
      AbortSignal.timeout(TOKEN_TIMEOUT_MS),
    )
    if (!isCurrent()) return null
    localStorage.setItem(SESSION_KEY, JSON.stringify(renewed))
    return renewed.accessToken
  } catch (error) {
    if (!(error instanceof SessionExpiredError)) throw error
    if (isCurrent()) localStorage.removeItem(SESSION_KEY)
    return null
  }
}

/** Signs out: off this device at once, then at Cognito, so that no copy can be renewed. */
export async function signOut(config: AuthConfig | null): Promise<void> {
  const session = readSession()
  localStorage.removeItem(SESSION_KEY)
  if (config !== null && session !== null) await revokeRefreshToken(config, session.refreshToken)
}

export async function startAdminSignIn(config: AuthConfig): Promise<void> {
  const state = randomToken()
  const verifier = randomToken()
  sessionStorage.setItem(PENDING_KEY, JSON.stringify({ state, verifier }))
  const url = new URL('/oauth2/authorize', config.origin)
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id: config.clientId,
    redirect_uri: redirectUri(),
    scope: 'openid',
    state,
    code_challenge: await codeChallenge(verifier),
    code_challenge_method: 'S256',
    // Cognito's own session would otherwise sign in again without a password.
    prompt: 'login',
  }).toString()
  window.location.assign(url.toString())
}

/** Exchanges the code of a redirect back for a session; throws when there is none to be had. */
export async function finishAdminSignIn(
  config: AuthConfig,
  params: URLSearchParams,
  now = new Date(),
): Promise<void> {
  const pending = readStored(sessionStorage, PENDING_KEY, pendingSchema)
  sessionStorage.removeItem(PENDING_KEY)
  const code = params.get('code')
  if (pending === null || code === null || pending.state !== params.get('state')) {
    throw new Error('admin sign-in: the redirect matches no sign-in started here')
  }
  const response = await fetch(new URL('/oauth2/token', config.origin), {
    method: 'POST',
    signal: AbortSignal.timeout(TOKEN_TIMEOUT_MS),
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: config.clientId,
      redirect_uri: redirectUri(),
      code,
      code_verifier: pending.verifier,
    }),
  })
  if (!response.ok) {
    throw new Error(`admin sign-in: token endpoint answered ${String(response.status)}`)
  }
  const tokens = tokenResponseSchema.parse(await response.json())
  const session: z.infer<typeof sessionSchema> = {
    accessToken: tokens.access_token,
    accessExpiresAt: new Date(now.getTime() + tokens.expires_in * 1000).toISOString(),
    refreshToken: tokens.refresh_token,
  }
  localStorage.setItem(SESSION_KEY, JSON.stringify(session))
}
