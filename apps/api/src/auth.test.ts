import { apiErrorSchema, TOKEN_HEADER, tokenHeaderValue } from '@gainframe/shared'
import { Hono } from 'hono'
import { sign } from 'hono/jwt'
import { describe, expect, it, vi } from 'vitest'

import { type AuthConfig, createKeyCache, type Jwks, requireUser } from './auth.ts'
import { claims, keyPair } from './auth.fixture.ts'
import type { AppEnv } from './context.ts'

const config: AuthConfig = {
  issuer: 'https://cognito-idp.ap-southeast-1.amazonaws.com/ap-southeast-1_test',
  clientId: 'web-client',
}

const now = () => Math.floor(Date.now() / 1000)

async function setup() {
  const { signingKey, publicKey } = await keyPair('key-1')
  const keys: Jwks = [publicKey]
  const app = new Hono<AppEnv>()
  app.use(async (c, next) => {
    c.set('requestId', 'req-1')
    await next()
  })
  app.use(requireUser(config, () => Promise.resolve(keys)))
  app.get('/whoami', (c) => c.json({ userId: c.var.userId, aiAllowed: c.var.aiAllowed }))
  const call = (token: string | null) =>
    app.request('/whoami', {
      headers: token === null ? {} : { [TOKEN_HEADER]: tokenHeaderValue(token) },
    })
  return { signingKey, call }
}

async function expectUnauthorized(response: Response) {
  expect(response.status).toBe(401)
  expect(apiErrorSchema.parse(await response.json()).error).toEqual({
    code: 'unauthorized',
    message: 'Sign-in required',
    requestId: 'req-1',
  })
}

describe('requireUser', () => {
  it("takes the user ID from a valid access token's sub", async () => {
    const { signingKey, call } = await setup()
    const response = await call(await sign(claims(config), signingKey))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ userId: 'user-a', aiAllowed: false })
  })

  it('allows AI only for a token in the ai group', async () => {
    const { signingKey, call } = await setup()
    const member = await call(await sign(claims(config, { 'cognito:groups': ['ai'] }), signingKey))
    expect(await member.json()).toEqual({ userId: 'user-a', aiAllowed: true })
    const other = await call(
      await sign(claims(config, { 'cognito:groups': ['admins'] }), signingKey),
    )
    expect(await other.json()).toEqual({ userId: 'user-a', aiAllowed: false })
  })

  it('rejects a request without a token', async () => {
    const { call } = await setup()
    await expectUnauthorized(await call(null))
  })

  it('rejects a token that is not a JWT', async () => {
    const { call } = await setup()
    await expectUnauthorized(await call('not-a-token'))
  })

  it('rejects an expired token', async () => {
    const { signingKey, call } = await setup()
    await expectUnauthorized(await call(await sign(claims(config, { exp: now() - 1 }), signingKey)))
  })

  it('rejects a token without an expiry, which would never expire', async () => {
    const { signingKey, call } = await setup()
    await expectUnauthorized(await call(await sign(claims(config, { exp: undefined }), signingKey)))
  })

  it('rejects a token from another issuer', async () => {
    const { signingKey, call } = await setup()
    const token = await sign(claims(config, { iss: 'https://example.com/other' }), signingKey)
    await expectUnauthorized(await call(token))
  })

  it("rejects another app client's token", async () => {
    const { signingKey, call } = await setup()
    await expectUnauthorized(
      await call(await sign(claims(config, { client_id: 'other' }), signingKey)),
    )
  })

  it('rejects an ID token, which is not meant for APIs', async () => {
    const { signingKey, call } = await setup()
    const token = await sign(claims(config, { token_use: 'id', aud: config.clientId }), signingKey)
    await expectUnauthorized(await call(token))
  })

  it('rejects a token signed by a key the issuer does not publish', async () => {
    const { call } = await setup()
    const { signingKey: stranger } = await keyPair('key-1')
    await expectUnauthorized(await call(await sign(claims(config), stranger)))
  })

  it('rejects a token whose signature was altered', async () => {
    const { signingKey, call } = await setup()
    const token = await sign(claims(config), signingKey)
    const [header, , signature] = token.split('.')
    const forged = btoa(JSON.stringify(claims(config, { sub: 'user-b' }))).replace(/=+$/, '')
    await expectUnauthorized(await call(`${header ?? ''}.${forged}.${signature ?? ''}`))
  })
})

describe('createKeyCache', () => {
  const key = (kid: string) => ({ kid, kty: 'RSA' as const, alg: 'RS256', n: 'n', e: 'AQAB' })

  it('loads the keys once while they hold the key ID asked for', async () => {
    const load = vi.fn(() => Promise.resolve([key('a')]))
    const keysFor = createKeyCache(load)
    await keysFor('a')
    await keysFor('a')
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('reloads for an unknown key ID, at most once per interval', async () => {
    let time = 0
    const load = vi.fn(() => Promise.resolve([key('a')]))
    const keysFor = createKeyCache(load, () => time)
    await keysFor('a')
    time = 60_000
    await keysFor('b')
    expect(load).toHaveBeenCalledTimes(1)
    time = 5 * 60_000
    await keysFor('b')
    expect(load).toHaveBeenCalledTimes(2)
  })
})
