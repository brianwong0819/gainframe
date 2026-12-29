import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { accessToken, finishAdminSignIn, hasSession, signOut, startAdminSignIn } from './session'

const config = { origin: 'https://admin.auth.example.com', clientId: 'admin-client' }
const NOW = new Date('2026-12-28T00:00:00.000Z')
const later = (ms: number) => new Date(NOW.getTime() + ms)
const MINUTE = 60_000

let assigned: URL
const store = new Map<string, string>()
const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  store.clear()
  fetchMock.mockReset()
  for (const name of ['sessionStorage', 'localStorage']) {
    vi.stubGlobal(name, {
      getItem: (key: string) => store.get(`${name}.${key}`) ?? null,
      setItem: (key: string, value: string) => store.set(`${name}.${key}`, value),
      removeItem: (key: string) => store.delete(`${name}.${key}`),
    })
  }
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
    expect(hasSession()).toBe(false)
  })

  it('reads damaged storage as signed out', () => {
    store.set('localStorage.gainframe.admin.session', '{')
    expect(hasSession()).toBe(false)
  })
})

describe('admin session', () => {
  async function signIn() {
    fetchMock.mockResolvedValueOnce(Response.json(tokens))
    await finishAdminSignIn(config, await redirectBack(), NOW)
    fetchMock.mockClear()
  }
  const sentBody = () => {
    const body = fetchMock.mock.calls[0]?.[1]?.body
    return body instanceof URLSearchParams ? Object.fromEntries(body) : null
  }

  it('outlives the tab, and uses the access token while it lasts', async () => {
    await signIn()
    for (const key of store.keys()) if (key.startsWith('sessionStorage.')) store.delete(key)
    expect(hasSession()).toBe(true)
    await expect(accessToken(config, { now: later(58 * MINUTE) })).resolves.toBe('access-1')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('renews the access token once its hour is over, and keeps the new one', async () => {
    await signIn()
    fetchMock.mockResolvedValueOnce(Response.json({ access_token: 'access-2', expires_in: 3600 }))
    await expect(accessToken(config, { now: later(600 * MINUTE) })).resolves.toBe('access-2')
    expect(sentBody()).toEqual({
      grant_type: 'refresh_token',
      client_id: 'admin-client',
      refresh_token: 'refresh-1',
    })
    await expect(accessToken(config, { now: later(601 * MINUTE) })).resolves.toBe('access-2')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('ends when Cognito no longer renews it', async () => {
    await signIn()
    fetchMock.mockResolvedValueOnce(Response.json({ error: 'invalid_grant' }, { status: 400 }))
    await expect(accessToken(config, { now: later(600 * MINUTE) })).resolves.toBeNull()
    expect(hasSession()).toBe(false)
  })

  it('renews a token the API refused, whatever this device’s clock says', async () => {
    await signIn()
    fetchMock.mockResolvedValueOnce(Response.json({ access_token: 'access-2', expires_in: 3600 }))
    await expect(accessToken(config, { refused: 'access-1', now: NOW })).resolves.toBe('access-2')
    await expect(accessToken(config, { refused: 'access-1', now: NOW })).resolves.toBe('access-2')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('that was replaced by a new sign-in does not take it along when it ends', async () => {
    await signIn()
    let answer: (response: Response) => void = () => undefined
    fetchMock.mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve
      }),
    )
    const renewal = accessToken(config, { now: later(600 * MINUTE) })
    const params = await redirectBack()
    fetchMock.mockResolvedValueOnce(Response.json({ ...tokens, refresh_token: 'refresh-2' }))
    await finishAdminSignIn(config, params, later(600 * MINUTE))
    answer(Response.json({ error: 'invalid_grant' }, { status: 400 }))
    await expect(renewal).resolves.toBeNull()
    expect(hasSession()).toBe(true)
  })

  it('survives a renewal that the network lost', async () => {
    await signIn()
    fetchMock.mockRejectedValueOnce(new TypeError('Load failed'))
    await expect(accessToken(config, { now: later(600 * MINUTE) })).rejects.toThrow('Load failed')
    expect(hasSession()).toBe(true)
  })

  it('is deleted and revoked at sign-out', async () => {
    await signIn()
    fetchMock.mockResolvedValueOnce(new Response(null))
    const done = signOut(config)
    expect(hasSession()).toBe(false)
    await done
    expect(fetchMock.mock.calls[0]?.[0]).toEqual(new URL('/oauth2/revoke', config.origin))
    expect(sentBody()).toEqual({ token: 'refresh-1', client_id: 'admin-client' })
    expect([...store.values()].join()).not.toMatch(/access-1|refresh-1/)
  })

  it('is not brought back by a renewal that was under way at sign-out', async () => {
    await signIn()
    let answer: (response: Response) => void = () => undefined
    fetchMock.mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve
      }),
    )
    const renewal = accessToken(config, { now: later(600 * MINUTE) })
    fetchMock.mockResolvedValueOnce(new Response(null))
    await signOut(config)
    answer(Response.json({ access_token: 'access-2', expires_in: 3600 }))
    await expect(renewal).resolves.toBeNull()
    expect(hasSession()).toBe(false)
  })
})
