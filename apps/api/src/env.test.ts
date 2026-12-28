import { describe, expect, it } from 'vitest'

import { loadAdminEnv, loadLambdaEnv, parseEnv, readRelease } from './env.ts'

const auth = {
  AUTH_ISSUER: 'https://cognito-idp.ap-southeast-1.amazonaws.com/ap-southeast-1_test',
  AUTH_CLIENT_ID: 'web-client',
}

describe('parseEnv', () => {
  it('accepts a postgres connection string', () => {
    const url = 'postgres://gainframe:gainframe@localhost:5432/gainframe'

    expect(parseEnv({ DATABASE_URL: url, ...auth })).toEqual({ DATABASE_URL: url, ...auth })
  })

  it('accepts the postgresql scheme used by Neon', () => {
    const url = 'postgresql://app:secret@example.neon.tech/gainframe?sslmode=require'

    expect(parseEnv({ DATABASE_URL: url, ...auth }).DATABASE_URL).toBe(url)
  })

  it('rejects a missing DATABASE_URL', () => {
    expect(() => parseEnv({ ...auth })).toThrow(/DATABASE_URL/)
  })

  it('rejects a non-postgres URL', () => {
    expect(() => parseEnv({ DATABASE_URL: 'https://example.com', ...auth })).toThrow(/DATABASE_URL/)
  })

  it('rejects a missing token issuer or client', () => {
    const url = 'postgres://gainframe:gainframe@localhost:5432/gainframe'
    expect(() => parseEnv({ DATABASE_URL: url })).toThrow(/AUTH_ISSUER[\s\S]*AUTH_CLIENT_ID/)
  })
})

describe('loadLambdaEnv', () => {
  const url = 'postgresql://app:secret@example.neon.tech/gainframe?sslmode=require'

  const names = {
    DATABASE_URL_PARAMETER: '/gainframe/dev/database-url',
    AUTH_CONFIG_PARAMETER: '/gainframe/dev/auth-config',
    ANTHROPIC_API_KEY_PARAMETER: '/gainframe/dev/anthropic-api-key',
    VAPID_PRIVATE_KEY_PARAMETER: '/gainframe/dev/vapid-private-key',
  }
  const VAPID_PEM = '-----BEGIN PRIVATE KEY-----\ntest\n-----END PRIVATE KEY-----\n'
  const authConfig = JSON.stringify({ issuer: auth.AUTH_ISSUER, clientId: auth.AUTH_CLIENT_ID })

  it('reads the database URL, the auth settings, the Anthropic API key and the VAPID key from the SSM parameters named in the environment', async () => {
    const values: Record<string, string> = {
      '/gainframe/dev/database-url': url,
      '/gainframe/dev/auth-config': authConfig,
      '/gainframe/dev/anthropic-api-key': 'sk-test',
      '/gainframe/dev/vapid-private-key': VAPID_PEM,
    }
    const getParameter = (name: string) =>
      values[name] === undefined
        ? Promise.reject(new Error(`unexpected parameter ${name}`))
        : Promise.resolve(values[name])

    expect(await loadLambdaEnv(names, getParameter)).toEqual({
      DATABASE_URL: url,
      ...auth,
      ANTHROPIC_API_KEY: 'sk-test',
      VAPID_PRIVATE_KEY: VAPID_PEM,
    })
  })

  it('rejects a parameter name outside the project prefix', async () => {
    await expect(
      loadLambdaEnv({ ...names, DATABASE_URL_PARAMETER: '/other/database-url' }, () =>
        Promise.resolve(url),
      ),
    ).rejects.toThrow(/DATABASE_URL_PARAMETER/)
  })

  it('rejects the placeholder value Terraform writes before the owner sets the real one', async () => {
    await expect(
      loadLambdaEnv(names, (name) =>
        Promise.resolve(name === names.AUTH_CONFIG_PARAMETER ? authConfig : 'placeholder'),
      ),
    ).rejects.toThrow(/DATABASE_URL/)
  })
})

describe('readRelease', () => {
  it('returns the git SHA from RELEASE', () => {
    expect(readRelease({ RELEASE: '3f2c1ab' })).toBe('3f2c1ab')
  })

  it('reports local when RELEASE is not set', () => {
    expect(readRelease({})).toBe('local')
  })
})

describe('loadAdminEnv', () => {
  it('reads the admin pool and the database URL from the parameters named in the environment', async () => {
    const pool = { issuer: auth.AUTH_ISSUER, clientId: 'admin-client' }
    const url = 'postgresql://app:secret@example.neon.tech/gainframe'
    const source = {
      AUTH_CONFIG_PARAMETER: '/gainframe/dev/admin-auth-config',
      DATABASE_URL_PARAMETER: '/gainframe/dev/database-url',
      APP_AUTH_ISSUER: auth.AUTH_ISSUER,
      REQUEST_FUNCTIONS: 'gainframe-dev-api,gainframe-dev-coach',
      ERROR_NAMESPACE: 'Gainframe/gainframe-dev',
    }
    const getParameter = (name: string) =>
      Promise.resolve(name === source.AUTH_CONFIG_PARAMETER ? JSON.stringify(pool) : url)
    expect(await loadAdminEnv(source, getParameter)).toEqual({
      auth: pool,
      databaseUrl: url,
      appIssuer: auth.AUTH_ISSUER,
      requestFunctions: ['gainframe-dev-api', 'gainframe-dev-coach'],
      errorNamespace: 'Gainframe/gainframe-dev',
    })
  })
})
