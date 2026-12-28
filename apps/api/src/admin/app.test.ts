import { randomUUID } from 'node:crypto'

import { TOKEN_HEADER, tokenHeaderValue } from '@gainframe/shared'
import { drizzle } from 'drizzle-orm/node-postgres'
import { sign } from 'hono/jwt'
import { describe, expect, it } from 'vitest'

import { claims, keyPair } from '../auth.fixture.ts'
import { requireUser } from '../auth.ts'
import { createLogger } from '../log.ts'
import { createAdminApp } from './app.ts'

const POOLS = 'https://cognito-idp.ap-southeast-1.amazonaws.com/ap-southeast-1_'
const adminPool = { issuer: `${POOLS}admin`, clientId: 'admin-client' }
const appPool = { issuer: `${POOLS}app`, clientId: 'web-client' }

async function setup() {
  const admin = await keyPair('admin-key')
  const user = await keyPair('user-key')
  const app = createAdminApp({
    log: createLogger({ release: 'test', write: () => undefined }),
    requireAdmin: requireUser(adminPool, () => Promise.resolve([admin.publicKey])),
    // No request here gets past the sign-in to a route.
    db: drizzle.mock(),
    directory: {
      listUsers: () => Promise.reject(new Error('no directory here')),
      findUser: () => Promise.reject(new Error('no directory here')),
      aiMembers: () => Promise.reject(new Error('no directory here')),
      setAiAllowed: () => Promise.reject(new Error('no directory here')),
    },
    readTraffic: () => Promise.reject(new Error('no metrics here')),
  })
  const status = async (path: string, token?: string, method = 'GET') => {
    const headers = token === undefined ? {} : { [TOKEN_HEADER]: tokenHeaderValue(token) }
    return (await app.request(path, { method, headers })).status
  }
  return { admin, user, status }
}

describe('the admin function', () => {
  it('answers only its health route without a token', async () => {
    const { status } = await setup()
    expect(await status('/api/admin/health')).toBe(200)
    expect(await status('/api/admin/accounts')).toBe(401)
  })

  it('lets a token of the admin pool past the sign-in', async () => {
    const { admin, status } = await setup()
    const token = await sign(claims(adminPool), admin.signingKey)
    expect(await status('/api/admin/unknown', token)).toBe(404)
  })

  it("refuses the app's own users, whatever their token claims", async () => {
    const { admin, user, status } = await setup()
    const tokens = await Promise.all([
      sign(claims(appPool), user.signingKey),
      // Signed by the app's pool, with the admin pool's names in it.
      sign(claims(adminPool), user.signingKey),
      sign({ ...claims(adminPool), 'cognito:groups': ['ai', 'admin'] }, user.signingKey),
      // The right key for another client or issuer.
      sign({ ...claims(adminPool), client_id: appPool.clientId }, admin.signingKey),
      sign({ ...claims(adminPool), iss: appPool.issuer }, admin.signingKey),
    ])
    for (const token of [undefined, ...tokens]) {
      expect(await status('/api/admin/overview', token)).toBe(401)
      expect(await status(`/api/admin/accounts/${randomUUID()}`, token, 'PATCH')).toBe(401)
    }
  })
})
