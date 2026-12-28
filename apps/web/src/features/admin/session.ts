// The admin account's sign-in (ADR-0013): a full-page redirect with PKCE, like
// the app's own (`src/auth/sign-in.ts`), but apart from it. The access token
// stays in sessionStorage, so it ends with the browser tab or after an hour;
// the refresh token is dropped.
import { z } from 'zod'

import type { AuthConfig } from '@/auth/config'
import { codeChallenge, randomToken } from '@/auth/pkce'

const PENDING_KEY = 'gainframe.admin.pending'
const SESSION_KEY = 'gainframe.admin.session'
const TOKEN_TIMEOUT_MS = 30 * 1000

const pendingSchema = z.object({ state: z.string(), verifier: z.string() })
const sessionSchema = z.object({ accessToken: z.string().min(1), expiresAt: z.number() })
const tokenResponseSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().positive(),
})

function readStored<T>(key: string, schema: z.ZodType<T>): T | null {
  const raw = sessionStorage.getItem(key)
  if (raw === null) return null
  try {
    return schema.safeParse(JSON.parse(raw)).data ?? null
  } catch {
    return null
  }
}

const redirectUri = () => `${window.location.origin}/admin`

/** The access token of a session that has not ended, else null. */
export function readToken(now = Date.now()): string | null {
  const session = readStored(SESSION_KEY, sessionSchema)
  return session !== null && session.expiresAt > now ? session.accessToken : null
}

export function endSession(): void {
  sessionStorage.removeItem(SESSION_KEY)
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
  now = Date.now(),
): Promise<void> {
  const pending = readStored(PENDING_KEY, pendingSchema)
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
  sessionStorage.setItem(
    SESSION_KEY,
    JSON.stringify({
      accessToken: tokens.access_token,
      expiresAt: now + tokens.expires_in * 1000,
    }),
  )
}
