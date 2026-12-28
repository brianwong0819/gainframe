import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { finishSignIn, SignInError, startSignIn } from './sign-in'

const config = { origin: 'https://gainframe-dev.auth.example.com', clientId: 'client-1' }
const NOW = new Date('2026-11-22T06:00:00.000Z')

function idToken(claims: object): string {
  const payload = btoa(JSON.stringify(claims)).replace(/=+$/, '')
  return `header.${payload}.signature`
}

const tokenResponse = {
  access_token: 'access-1',
  id_token: idToken({ sub: 'sub-1', email: 'someone@example.com' }),
  refresh_token: 'refresh-1',
  expires_in: 3600,
  token_type: 'Bearer',
}

let assigned: string | null
const store = new Map<string, string>()

beforeEach(() => {
  assigned = null
  store.clear()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
  })
  vi.stubGlobal('window', {
    location: {
      origin: 'https://app.example.com',
      assign: (url: string) => {
        assigned = url
      },
    },
  })
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

// Starts a sign-in and returns the redirect back Cognito would send.
async function redirectBack(): Promise<URLSearchParams> {
  await startSignIn(config, 'email')
  const url = new URL(assigned ?? '')
  return new URLSearchParams({ code: 'code-1', state: url.searchParams.get('state') ?? '' })
}

describe('sign-in by redirect', () => {
  it('sends the whole page to the authorize endpoint with a PKCE challenge', async () => {
    await startSignIn(config, 'email')
    const url = new URL(assigned ?? '')

    expect(url.origin + url.pathname).toBe(`${config.origin}/oauth2/authorize`)
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      response_type: 'code',
      client_id: 'client-1',
      redirect_uri: 'https://app.example.com/settings/sign-in',
      scope: 'openid email',
      code_challenge_method: 'S256',
    })
    expect(url.searchParams.has('identity_provider')).toBe(false)
  })

  it('sends Google sign-in straight to Google', async () => {
    await startSignIn(config, 'google')
    expect(new URL(assigned ?? '').searchParams.get('identity_provider')).toBe('Google')
  })

  it('lets the user choose the account when a device signs in again', async () => {
    await startSignIn(config, 'email', { again: true })
    expect(new URL(assigned ?? '').searchParams.get('prompt')).toBe('login')
    await startSignIn(config, 'google', { again: true })
    expect(new URL(assigned ?? '').searchParams.get('prompt')).toBe('select_account')
    await startSignIn(config, 'email')
    expect(new URL(assigned ?? '').searchParams.has('prompt')).toBe(false)
  })

  it('exchanges the code with the saved verifier and returns the session', async () => {
    let body = new URLSearchParams()
    vi.stubGlobal('fetch', (_url: URL, init: RequestInit) => {
      if (init.body instanceof URLSearchParams) body = init.body
      return Promise.resolve(Response.json(tokenResponse))
    })
    const params = await redirectBack()

    await expect(finishSignIn(config, params)).resolves.toEqual({
      userId: 'sub-1',
      email: 'someone@example.com',
      accessToken: 'access-1',
      accessExpiresAt: '2026-11-22T07:00:00.000Z',
      refreshToken: 'refresh-1',
      expired: false,
      method: 'email',
    })
    expect(body.get('code')).toBe('code-1')
    expect(body.get('code_verifier')).toMatch(/^[\w-]{43}$/)
  })

  it('refuses a redirect whose state this device did not start', async () => {
    await redirectBack()
    const forged = new URLSearchParams({ code: 'code-1', state: 'forged' })

    await expect(finishSignIn(config, forged)).rejects.toEqual(new SignInError('no_pending'))
  })

  it('uses a pending sign-in once, so a reload of the redirect does not exchange again', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(Response.json(tokenResponse)))
    const params = await redirectBack()
    await finishSignIn(config, params)

    await expect(finishSignIn(config, params)).rejects.toEqual(new SignInError('no_pending'))
  })

  it('asks for one more Google sign-in after Cognito linked the accounts', async () => {
    const linkedError = (state: string) =>
      new URLSearchParams({
        error: 'invalid_request',
        error_description: 'Already found an entry for username google_1234 ',
        state,
      })
    await startSignIn(config, 'google')
    const first = new URL(assigned ?? '').searchParams.get('state') ?? ''
    await expect(finishSignIn(config, linkedError(first))).rejects.toEqual(
      new SignInError('linked'),
    )

    await startSignIn(config, 'google', { retried: true })
    const second = new URL(assigned ?? '').searchParams.get('state') ?? ''
    await expect(finishSignIn(config, linkedError(second))).rejects.toEqual(
      new SignInError('denied'),
    )
  })

  it('reports a cancelled sign-in and a refused exchange', async () => {
    await redirectBack()
    await expect(
      finishSignIn(config, new URLSearchParams({ error: 'access_denied' })),
    ).rejects.toEqual(new SignInError('denied'))

    vi.stubGlobal('fetch', () => Promise.resolve(new Response('{}', { status: 400 })))
    await expect(finishSignIn(config, await redirectBack())).rejects.toEqual(
      new SignInError('exchange', 'token endpoint answered 400'),
    )
  })

  it("names Cognito's refusal, so Diagnostics shows why the exchange failed", async () => {
    vi.stubGlobal('fetch', () =>
      Promise.resolve(new Response('{"error":"invalid_grant"}', { status: 400 })),
    )
    await expect(finishSignIn(config, await redirectBack())).rejects.toEqual(
      new SignInError('exchange', 'token endpoint answered 400 invalid_grant'),
    )

    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Load failed')))
    await expect(finishSignIn(config, await redirectBack())).rejects.toEqual(
      new SignInError('exchange', 'TypeError: Load failed'),
    )
  })

  it('gives up on a token request that never answers', async () => {
    let signal: AbortSignal | undefined
    vi.stubGlobal('fetch', (_url: URL, init: RequestInit) => {
      signal = init.signal ?? undefined
      return Promise.reject(new DOMException('timed out', 'TimeoutError'))
    })
    await expect(finishSignIn(config, await redirectBack())).rejects.toBeInstanceOf(SignInError)
    expect(signal).toBeInstanceOf(AbortSignal)
  })
})
