// Sign-in by full-page redirect with PKCE (ADR-0007): the page saves the state
// and verifier, leaves for Cognito, and the redirect back to SIGN_IN_PATH
// exchanges the code for tokens.
import { z } from 'zod'

import type { AuthConfig } from './config'
import { codeChallenge, randomToken } from './pkce'
import type { AuthSession } from './session'

const SIGN_IN_PATH = '/settings/sign-in'

// A sign-in left unfinished longer than this is stale; its code would have
// expired at Cognito too.
const PENDING_MAX_AGE_MS = 10 * 60 * 1000
const pendingKey = 'gainframe.sign-in.pending'

// `retried`: this sign-in is the automatic second attempt after Cognito linked
// a Google identity to an email account (see `linked` below).
const pendingSchema = z.object({
  state: z.string(),
  verifier: z.string(),
  startedAt: z.number(),
  method: z.enum(['email', 'google']),
  retried: z.boolean(),
})

// Storage can be unavailable (private mode, blocked site data); sign-in then
// fails at the redirect back with `no_pending`.
function writePending(value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(pendingKey)
    else localStorage.setItem(pendingKey, value)
  } catch {
    // Reported as no_pending when the redirect returns.
  }
}

function takePending(now: number) {
  let raw: string | null
  try {
    raw = localStorage.getItem(pendingKey)
  } catch {
    return null
  }
  writePending(null)
  if (raw === null) return null
  try {
    const result = pendingSchema.safeParse(JSON.parse(raw))
    return result.success && now - result.data.startedAt <= PENDING_MAX_AGE_MS ? result.data : null
  } catch {
    return null
  }
}

function redirectUri(): string {
  return `${window.location.origin}${SIGN_IN_PATH}`
}

// email: Cognito's managed login (sign-up, verification, reset). google: straight
// to Google; `identity_provider` skips managed login (ADR-0007).
export type SignInMethod = 'email' | 'google'

function authorizeUrl(
  config: AuthConfig,
  method: SignInMethod,
  state: string,
  challenge: string,
  again: boolean,
): string {
  const url = new URL('/oauth2/authorize', config.origin)
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id: config.clientId,
    redirect_uri: redirectUri(),
    scope: 'openid email',
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    ...(method === 'google' && { identity_provider: 'Google' }),
    // Without a prompt, a session still open at Cognito or Google would sign the
    // same account in again, which may not be the one this device belongs to.
    ...(again && { prompt: method === 'google' ? 'select_account' : 'login' }),
  }).toString()
  return url.toString()
}

// `again`: the device belongs to an account whose session expired.
export async function startSignIn(
  config: AuthConfig,
  method: SignInMethod,
  { retried = false, again = false }: { retried?: boolean; again?: boolean } = {},
): Promise<void> {
  const state = randomToken()
  const verifier = randomToken()
  writePending(JSON.stringify({ state, verifier, startedAt: Date.now(), method, retried }))
  window.location.assign(authorizeUrl(config, method, state, await codeChallenge(verifier), again))
}

// Why a redirect back did not sign in. `denied`: Cognito or the user ended the
// sign-in. `no_pending`: no matching sign-in was started on this device, or it
// is stale. `exchange`: the token endpoint refused or could not be reached.
// `linked`: the pre sign-up trigger linked this first Google sign-in to the
// email account with the same address, and Cognito failed the attempt as it
// always does after linking; signing in with Google once more succeeds.
// `other_account`: the device still belongs to another account (`joinAccount`).
export type SignInFailure = 'denied' | 'no_pending' | 'exchange' | 'linked' | 'other_account'

// Cognito's error description after the trigger linked the identity
// (apps/api/src/cognito/pre-sign-up.ts).
const LINKED_ERROR = 'Already found an entry for username'

// `detail` says what Cognito or the network answered, for Diagnostics: an OAuth
// error code or an HTTP status, never a code, verifier or token.
export class SignInError extends Error {
  constructor(
    readonly failure: SignInFailure,
    detail?: string,
  ) {
    super(
      detail === undefined
        ? `sign-in failed: ${failure}`
        : `sign-in failed: ${failure} (${detail})`,
    )
    this.name = 'SignInError'
  }
}

// A token request still unanswered after this long has failed: the page would
// otherwise show "Signing in…" for as long as the platform keeps it open.
const TOKEN_TIMEOUT_MS = 30 * 1000

// The token endpoint's error body (RFC 6749 section 5.2).
const tokenErrorSchema = z.object({ error: z.string().max(64) })

async function tokenError(response: Response): Promise<string> {
  const body = tokenErrorSchema.safeParse(await response.json().catch(() => null))
  return `token endpoint answered ${String(response.status)}${body.success ? ` ${body.data.error}` : ''}`
}

const tokenResponseSchema = z.object({
  access_token: z.string(),
  id_token: z.string(),
  refresh_token: z.string(),
  expires_in: z.number().positive(),
})
const idClaimsSchema = z.object({ sub: z.string().min(1), email: z.string().min(1) })

// Display only: the ID token came straight from the token endpoint over TLS,
// and the API verifies the access token on every request (M2-03).
function idClaims(idToken: string) {
  const payload = (idToken.split('.')[1] ?? '').replace(/-/g, '+').replace(/_/g, '/')
  return idClaimsSchema.parse(JSON.parse(atob(payload)))
}

// True when the page was opened by Cognito's redirect back.
export function isSignInRedirect(params: URLSearchParams): boolean {
  return params.has('code') || params.has('error')
}

export async function finishSignIn(
  config: AuthConfig,
  params: URLSearchParams,
  now: Date = new Date(),
): Promise<AuthSession> {
  const pending = takePending(now.getTime())
  const code = params.get('code')
  if (
    pending?.method === 'google' &&
    !pending.retried &&
    params.get('error_description')?.includes(LINKED_ERROR) === true
  ) {
    throw new SignInError('linked')
  }
  if (params.has('error') || code === null) throw new SignInError('denied')
  if (pending?.state !== params.get('state')) {
    throw new SignInError('no_pending')
  }
  let response: Response
  try {
    response = await fetch(new URL('/oauth2/token', config.origin), {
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
  } catch (error) {
    throw new SignInError(
      'exchange',
      error instanceof Error ? `${error.name}: ${error.message.slice(0, 64)}` : 'fetch failed',
    )
  }
  if (!response.ok) throw new SignInError('exchange', await tokenError(response))
  const tokens = tokenResponseSchema.safeParse(await response.json().catch(() => null))
  if (!tokens.success) throw new SignInError('exchange', 'token response did not match')
  const { sub, email } = idClaims(tokens.data.id_token)
  return {
    userId: sub,
    email,
    accessToken: tokens.data.access_token,
    accessExpiresAt: new Date(now.getTime() + tokens.data.expires_in * 1000).toISOString(),
    refreshToken: tokens.data.refresh_token,
    expired: false,
    method: pending.method,
  }
}
