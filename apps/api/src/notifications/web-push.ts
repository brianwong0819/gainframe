// Sends one Web Push message (RFC 8030) with Node's crypto alone: the payload
// encrypted for the device (RFC 8291, aes128gcm) and the request signed with
// the server's VAPID key (RFC 8292). The `web-push` package does the same; it
// was left out because these two RFCs fit in this file and its test vectors.
import {
  createECDH,
  createPrivateKey,
  createPublicKey,
  type ECDH,
  hkdfSync,
  randomBytes,
  createCipheriv,
  sign,
} from 'node:crypto'

import type { NotificationMessage } from '@gainframe/shared'

// One record holds the whole message; push services accept 4,096 bytes of
// body, of which the header takes 86 and the tag and delimiter 17.
const RECORD_SIZE = 4096
const PLAINTEXT_MAX = RECORD_SIZE - 86 - 17
const SEND_TIMEOUT_MS = 5000
// A VAPID token may last up to 24 hours, and Apple asks for a new one no more
// than once an hour: tokens last 12 hours and are reused until 1 hour is left.
const TOKEN_LIFETIME_S = 12 * 60 * 60
const TOKEN_RENEW_S = 60 * 60

export interface DeviceKeys {
  p256dh: string
  auth: string
}

export interface PushTarget extends DeviceKeys {
  endpoint: string
}

export interface PushOptions {
  // How long the push service keeps an undelivered message.
  ttlS: number
  urgency: 'very-low' | 'low' | 'normal' | 'high'
}

// gone: the push service no longer knows the subscription (404 or 410); the
// caller deletes it.
export type SendNotification = (
  target: PushTarget,
  message: NotificationMessage,
  options: PushOptions,
) => Promise<'sent' | 'gone'>

/** The push service answered with a status other than success or gone. */
export class PushServiceError extends Error {
  readonly status: number

  constructor(status: number) {
    super(`Push service answered ${String(status)}`)
    this.name = 'PushServiceError'
    this.status = status
  }
}

const b64 = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64url')
const fromB64 = (text: string) => Buffer.from(text, 'base64url')

// For the tests: the RFC 8291 example fixes the sender's key pair and the salt.
export interface EncryptionSeed {
  senderPrivateKey: Buffer
  salt: Buffer
}

/** The aes128gcm body of one push message for the device's keys (RFC 8291). */
export function encryptPayload(
  plaintext: Uint8Array,
  device: DeviceKeys,
  seed?: EncryptionSeed,
): Buffer {
  if (plaintext.length > PLAINTEXT_MAX) {
    throw new Error(`Push payload of ${String(plaintext.length)} bytes is too large`)
  }
  const sender: ECDH = createECDH('prime256v1')
  if (seed === undefined) sender.generateKeys()
  else sender.setPrivateKey(seed.senderPrivateKey)
  const senderPublic = sender.getPublicKey()
  const devicePublic = fromB64(device.p256dh)
  // Throws for a point that is not on P-256, as the RFC requires.
  const ecdhSecret = sender.computeSecret(devicePublic)
  const salt = seed?.salt ?? randomBytes(16)

  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0'), devicePublic, senderPublic])
  const ikm = Buffer.from(hkdfSync('sha256', ecdhSecret, fromB64(device.auth), keyInfo, 32))
  const cek = Buffer.from(
    hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16),
  )
  const nonce = Buffer.from(
    hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12),
  )

  const cipher = createCipheriv('aes-128-gcm', cek, nonce)
  // 0x02 marks the last (and only) record; no padding follows it.
  const encrypted = Buffer.concat([
    cipher.update(plaintext),
    cipher.update(Buffer.from([2])),
    cipher.final(),
    cipher.getAuthTag(),
  ])

  const header = Buffer.alloc(16 + 4 + 1)
  salt.copy(header, 0)
  header.writeUInt32BE(RECORD_SIZE, 16)
  header.writeUInt8(senderPublic.length, 20)
  return Buffer.concat([header, senderPublic, encrypted])
}

/** The VAPID public key for `applicationServerKey`: uncompressed P-256, base64url. */
export function vapidPublicKey(privateKeyPem: string): string {
  const jwk = createPublicKey(createPrivateKey(privateKeyPem)).export({ format: 'jwk' })
  if (jwk.crv !== 'P-256' || jwk.x === undefined || jwk.y === undefined) {
    throw new Error('The VAPID key must be an EC key on P-256')
  }
  return b64(Buffer.concat([Buffer.from([4]), fromB64(jwk.x), fromB64(jwk.y)]))
}

/** A signed VAPID token (RFC 8292) for one push service origin. */
export function vapidToken(
  privateKeyPem: string,
  audience: string,
  subject: string,
  expiresAt: number,
): string {
  const encode = (value: object) => b64(Buffer.from(JSON.stringify(value)))
  const unsigned = `${encode({ typ: 'JWT', alg: 'ES256' })}.${encode({ aud: audience, exp: expiresAt, sub: subject })}`
  const signature = sign('sha256', Buffer.from(unsigned), {
    key: privateKeyPem,
    dsaEncoding: 'ieee-p1363',
  })
  return `${unsigned}.${b64(signature)}`
}

// Identifies the sender to push services, which may contact it about abuse.
export const VAPID_SUBJECT = 'https://github.com/brianwong0819/gainframe'

// The sender bound to the server's VAPID key; null where no key is configured,
// such as a local API without one.
export type Notifier = { publicKey: string; send: SendNotification } | null

/** The notifier for the configured key, or null without one. */
export function configuredNotifier(privateKeyPem: string | undefined): Notifier {
  return privateKeyPem === undefined
    ? null
    : webPushSender({ privateKeyPem, subject: VAPID_SUBJECT })
}

export interface WebPushConfig {
  privateKeyPem: string
  // A URL or mailto: that identifies the sender to the push service.
  subject: string
  fetch?: typeof globalThis.fetch
  now?: () => Date
}

/** A sender bound to the server's VAPID key, with its tokens cached per push service. */
export function webPushSender({
  privateKeyPem,
  subject,
  fetch = globalThis.fetch,
  now = () => new Date(),
}: WebPushConfig): NonNullable<Notifier> {
  const publicKey = vapidPublicKey(privateKeyPem)
  const tokens = new Map<string, { token: string; expiresAt: number }>()

  function tokenFor(audience: string): string {
    const nowS = Math.floor(now().getTime() / 1000)
    const cached = tokens.get(audience)
    if (cached !== undefined && cached.expiresAt - nowS > TOKEN_RENEW_S) return cached.token
    const expiresAt = nowS + TOKEN_LIFETIME_S
    const token = vapidToken(privateKeyPem, audience, subject, expiresAt)
    tokens.set(audience, { token, expiresAt })
    return token
  }

  const send: SendNotification = async (target, message, options) => {
    const body = encryptPayload(Buffer.from(JSON.stringify(message)), target)
    const response = await fetch(target.endpoint, {
      method: 'POST',
      headers: {
        authorization: `vapid t=${tokenFor(new URL(target.endpoint).origin)}, k=${publicKey}`,
        'content-encoding': 'aes128gcm',
        'content-type': 'application/octet-stream',
        ttl: String(options.ttlS),
        urgency: options.urgency,
      },
      body,
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    })
    if (response.ok) return 'sent'
    if (response.status === 404 || response.status === 410) return 'gone'
    throw new PushServiceError(response.status)
  }

  return { publicKey, send }
}
