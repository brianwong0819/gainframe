import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { endSession, finishAdminSignIn, readToken, startAdminSignIn } from './session'

const config = { origin: 'https://admin.auth.example.com', clientId: 'admin-client' }
const NOW = Date.UTC(2026, 11, 28)

let assigned: URL
const store = new Map<string, string>()
const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  store.clear()
  fetchMock.mockReset()
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
  })
  vi.stubGlobal('window', {
    location: {
      origin: 'https://app.example.com',
      assign: (url: string) => {
        assigned = new URL(url)
      },
    },
  })
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

async function redirectBack(): Promise<URLSearchParams> {
  await startAdminSignIn(config)
  return new URLSearchParams({ code: 'code-1', state: assigned.searchParams.get('state') ?? '' })
}

const tokens = { access_token: 'access-1', refresh_token: 'refresh-1', expires_in: 3600 }

describe('admin sign-in', () => {
  it('asks the admin pool for a password every time', async () => {
    await startAdminSignIn(config)
    expect(assigned.origin).toBe(config.origin)
    expect(Object.fromEntries(assigned.searchParams)).toMatchObject({
      client_id: 'admin-client',
      redirect_uri: 'https://app.example.com/admin',
      code_challenge_method: 'S256',
      prompt: 'login',
    })
  })

  it('keeps the access token for its hour and never the refresh token', async () => {
    fetchMock.mockResolvedValue(Response.json(tokens))
    await finishAdminSignIn(config, await redirectBack(), NOW)
    expect(readToken(NOW + 3_599_000)).toBe('access-1')
    expect(readToken(NOW + 3_600_000)).toBeNull()
    expect([...store.values()].join()).not.toContain('refresh-1')
    endSession()
    expect(readToken(NOW)).toBeNull()
  })

  it('refuses a redirect it did not start, and one used before', async () => {
    fetchMock.mockResolvedValue(Response.json(tokens))
    const params = await redirectBack()
    await expect(
      finishAdminSignIn(config, new URLSearchParams({ code: 'code-1', state: 'other' })),
    ).rejects.toThrow('matches no sign-in')
    await expect(finishAdminSignIn(config, params)).rejects.toThrow('matches no sign-in')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('stores nothing when the token endpoint refuses', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 400 }))
    await expect(finishAdminSignIn(config, await redirectBack(), NOW)).rejects.toThrow('400')
    expect(readToken(NOW)).toBeNull()
  })

  it('reads damaged storage as signed out', () => {
    store.set('gainframe.admin.session', '{')
    expect(readToken(NOW)).toBeNull()
  })
})
