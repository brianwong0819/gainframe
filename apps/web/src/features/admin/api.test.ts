import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AdminSignedOutError, changeAccount } from './api'

const KEY = 'gainframe.admin.session'
const store = new Map<string, string>()
const calls: { path: string; token: string | null }[] = []
let api: Response[] = []

const renewed = () => Response.json({ access_token: 'access-2', expires_in: 3600 })

beforeEach(() => {
  calls.length = 0
  store.set(
    KEY,
    JSON.stringify({
      accessToken: 'access-1',
      accessExpiresAt: new Date(Date.now() + 3_000_000).toISOString(),
      refreshToken: 'refresh-1',
    }),
  )
  vi.stubEnv('NEXT_PUBLIC_ADMIN_AUTH_ORIGIN', 'https://admin.auth.example.com')
  vi.stubEnv('NEXT_PUBLIC_ADMIN_AUTH_CLIENT_ID', 'admin-client')
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
  })
  vi.stubGlobal('fetch', (input: string | URL, init: RequestInit) => {
    const path = input instanceof URL ? input.pathname : input
    calls.push({ path, token: new Headers(init.headers).get('x-gainframe-token') })
    if (path === '/oauth2/token') return Promise.resolve(renewed())
    return Promise.resolve(api.shift() ?? new Response(null))
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('admin requests', () => {
  it('renews a refused token once and sends the change again', async () => {
    api = [new Response(null, { status: 401 }), new Response(null)]
    await changeAccount('1', { aiAllowed: true })
    expect(calls).toEqual([
      { path: '/api/admin/accounts/1', token: 'Bearer access-1' },
      { path: '/oauth2/token', token: null },
      { path: '/api/admin/accounts/1', token: 'Bearer access-2' },
    ])
    expect(store.has(KEY)).toBe(true)
  })

  it('gives the session up, here and at Cognito, when the new token is refused too', async () => {
    api = [new Response(null, { status: 401 }), new Response(null, { status: 401 })]
    await expect(changeAccount('1', { aiAllowed: true })).rejects.toThrow(AdminSignedOutError)
    expect(calls.at(-1)?.path).toBe('/oauth2/revoke')
    expect(store.has(KEY)).toBe(false)
  })
})
