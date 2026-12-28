// Tokens for the tests of the two user pools' sign-in checks.
import type { AuthConfig } from './auth.ts'

// A signing key and its public half as the pool's key set lists it.
export async function keyPair(kid: string) {
  const pair = await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify'],
  )
  const privateJwk = await crypto.subtle.exportKey('jwk', pair.privateKey)
  const publicJwk = await crypto.subtle.exportKey('jwk', pair.publicKey)
  return {
    signingKey: { ...privateJwk, kid, alg: 'RS256' },
    publicKey: {
      kid,
      kty: 'RSA' as const,
      alg: 'RS256',
      n: publicJwk.n ?? '',
      e: publicJwk.e ?? '',
    },
  }
}

// An access token shaped like Cognito's.
export function claims(config: AuthConfig, overrides: Record<string, unknown> = {}) {
  const now = Math.floor(Date.now() / 1000)
  return {
    sub: 'user-a',
    username: 'user-a',
    iss: config.issuer,
    client_id: config.clientId,
    token_use: 'access',
    scope: 'openid email',
    iat: now,
    exp: now + 3600,
    ...overrides,
  }
}
