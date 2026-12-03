import { createPublicKey, generateKeyPairSync, verify } from 'node:crypto'

import { DECLARATIVE_WEB_PUSH, type NotificationMessage } from '@gainframe/shared'
import { describe, expect, it } from 'vitest'

import {
  encryptPayload,
  PushServiceError,
  vapidPublicKey,
  vapidToken,
  webPushSender,
} from './web-push.ts'

const fromB64 = (text: string) => Buffer.from(text.replace(/\s/g, ''), 'base64url')

// The example in RFC 8291 section 5 and appendix A. These keys are published
// test values, not secrets, so the secret scan is told to skip them.
const RFC = {
  plaintext: 'When I grow up, I want to be a watermelon',
  device: {
    p256dh:
      'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
    auth: 'BTBZMqHH6r4Tts7J_aSIgg', // gitleaks:allow
  },
  senderPrivateKey: fromB64('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw'), // gitleaks:allow
  salt: fromB64('DGv6ra1nlYgDCS1FRnbzlw'),
  body: fromB64(`DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27ml
    mlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPT
    pK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN`),
}

const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
const PRIVATE_KEY_PEM = privateKey.export({ format: 'pem', type: 'pkcs8' }).toString()

const MESSAGE: NotificationMessage = {
  web_push: DECLARATIVE_WEB_PUSH,
  notification: { title: 'Rest is over', body: 'Next: set 3', navigate: 'https://app.test/' },
}
const TARGET = { endpoint: 'https://web.push.apple.com/QGuQyavXutnMH', ...RFC.device }
const OPTIONS = { ttlS: 60, urgency: 'high' } as const

function decodeToken(token: string) {
  const [header = '', claims = '', signature = ''] = token.split('.')
  return {
    header: JSON.parse(Buffer.from(header, 'base64url').toString()) as unknown,
    claims: JSON.parse(Buffer.from(claims, 'base64url').toString()) as unknown,
    signed: `${header}.${claims}`,
    signature: Buffer.from(signature, 'base64url'),
  }
}

describe('encryptPayload', () => {
  it('produces the RFC 8291 example body from its keys and salt', () => {
    const body = encryptPayload(Buffer.from(RFC.plaintext), RFC.device, {
      senderPrivateKey: RFC.senderPrivateKey,
      salt: RFC.salt,
    })
    expect(body.toString('base64url')).toBe(RFC.body.toString('base64url'))
  })

  it('uses a fresh salt and sender key for every message', () => {
    const first = encryptPayload(Buffer.from(RFC.plaintext), RFC.device)
    const second = encryptPayload(Buffer.from(RFC.plaintext), RFC.device)
    expect(first.length).toBe(RFC.body.length)
    expect(first.subarray(0, 16).equals(second.subarray(0, 16))).toBe(false)
  })

  it('refuses a device key that is not a point on P-256', () => {
    const notAPoint = Buffer.alloc(65, 1)
    notAPoint[0] = 4
    expect(() =>
      encryptPayload(Buffer.from('x'), { ...RFC.device, p256dh: notAPoint.toString('base64url') }),
    ).toThrow()
  })

  it('refuses a payload that does not fit in one record', () => {
    expect(() => encryptPayload(Buffer.alloc(4000), RFC.device)).toThrow(/too large/)
  })
})

describe('VAPID', () => {
  it('derives the uncompressed public key of the private key', () => {
    const publicKey = Buffer.from(vapidPublicKey(PRIVATE_KEY_PEM), 'base64url')
    const jwk = createPublicKey(PRIVATE_KEY_PEM).export({ format: 'jwk' })
    expect(publicKey.length).toBe(65)
    expect(publicKey[0]).toBe(4)
    expect(publicKey.subarray(1, 33).toString('base64url')).toBe(jwk.x)
  })

  it('signs an ES256 token that the public key verifies', () => {
    const token = decodeToken(
      vapidToken(PRIVATE_KEY_PEM, 'https://web.push.apple.com', 'https://app.test', 1_800_000_000),
    )
    expect(token.header).toEqual({ typ: 'JWT', alg: 'ES256' })
    expect(token.claims).toEqual({
      aud: 'https://web.push.apple.com',
      exp: 1_800_000_000,
      sub: 'https://app.test',
    })
    expect(token.signature.length).toBe(64)
    expect(
      verify(
        'sha256',
        Buffer.from(token.signed),
        { key: createPublicKey(PRIVATE_KEY_PEM), dsaEncoding: 'ieee-p1363' },
        token.signature,
      ),
    ).toBe(true)
  })
})

describe('webPushSender', () => {
  function senderAnswering(status: number, at = { now: new Date('2026-12-03T00:00:00Z') }) {
    const requests: { url: Parameters<typeof fetch>[0]; init: RequestInit }[] = []
    const sender = webPushSender({
      privateKeyPem: PRIVATE_KEY_PEM,
      subject: 'https://app.test',
      now: () => at.now,
      fetch: (input, init) => {
        requests.push({ url: input, init: init ?? {} })
        return Promise.resolve(new Response(null, { status }))
      },
    })
    return { sender, requests, at }
  }

  const headersOf = (init: RequestInit) => new Headers(init.headers)

  it('posts an encrypted body with the VAPID authorization and delivery headers', async () => {
    const { sender, requests } = senderAnswering(201)
    await expect(sender.send(TARGET, MESSAGE, OPTIONS)).resolves.toBe('sent')

    const [request] = requests
    expect(request?.url).toBe(TARGET.endpoint)
    const headers = headersOf(request?.init ?? {})
    expect(headers.get('content-encoding')).toBe('aes128gcm')
    expect(headers.get('ttl')).toBe('60')
    expect(headers.get('urgency')).toBe('high')
    const [, token = '', key] =
      /^vapid t=([^,]+), k=(.+)$/.exec(headers.get('authorization') ?? '') ?? []
    expect(key).toBe(sender.publicKey)
    expect(decodeToken(token).claims).toMatchObject({
      aud: 'https://web.push.apple.com',
      exp: Date.parse('2026-12-03T12:00:00Z') / 1000,
    })
  })

  it('reuses a token for the same push service until an hour before it expires', async () => {
    const { sender, requests, at } = senderAnswering(201)
    const tokenOf = (index: number) => headersOf(requests[index]?.init ?? {}).get('authorization')

    await sender.send(TARGET, MESSAGE, OPTIONS)
    at.now = new Date('2026-12-03T10:59:00Z')
    await sender.send(TARGET, MESSAGE, OPTIONS)
    expect(tokenOf(1)).toBe(tokenOf(0))

    at.now = new Date('2026-12-03T11:01:00Z')
    await sender.send(TARGET, MESSAGE, OPTIONS)
    expect(tokenOf(2)).not.toBe(tokenOf(0))
  })

  it.each([404, 410])(
    'reports a subscription the push service answers %i for as gone',
    async (status) => {
      const { sender } = senderAnswering(status)
      await expect(sender.send(TARGET, MESSAGE, OPTIONS)).resolves.toBe('gone')
    },
  )

  it('throws with the status of any other failure', async () => {
    const { sender } = senderAnswering(403)
    await expect(sender.send(TARGET, MESSAGE, OPTIONS)).rejects.toEqual(new PushServiceError(403))
  })
})
