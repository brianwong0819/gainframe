import { randomBytes, randomUUID } from 'node:crypto'

import {
  type NotificationMessage,
  type NotificationSubscription,
  notificationKeyResponseSchema,
  notificationTestResponseSchema,
  TOKEN_HEADER,
} from '@gainframe/shared'
import { eq } from 'drizzle-orm'
import type { MiddlewareHandler } from 'hono'
import { afterAll, describe, expect, it } from 'vitest'

import { createApp } from '../app.ts'
import type { AppEnv } from '../context.ts'
import { createDatabase, createPool } from '../db/client.ts'
import { pushSubscriptions } from '../db/schema.ts'
import { parseDatabaseUrl } from '../env.ts'
import { createLogger } from '../log.ts'
import { DEVICES_PER_USER, notifyUser, saveSubscription } from '../notifications/subscriptions.ts'
import type { PushTarget, SendNotification } from '../notifications/web-push.ts'

const log = createLogger({ release: 'test', write: () => undefined })
const pool = createPool(parseDatabaseUrl(process.env), log)
const db = createDatabase(pool)
const NOW = new Date('2026-12-03T12:00:00.000Z')
const PUBLIC_KEY = Buffer.alloc(65, 4).toString('base64url')

// Stands in for auth.ts: the token is the user's `sub`.
const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  const sub = c.req.header(TOKEN_HEADER)?.replace('Bearer ', '') ?? ''
  c.set('userId', sub)
  c.set('username', `name-of-${sub}`)
  return next()
}

// The push service: each endpoint answers as `answers` says (201 by default).
const sent: { target: PushTarget; message: NotificationMessage }[] = []
const answers = new Map<string, 'gone' | 'fail'>()
const send: SendNotification = (target, message) => {
  sent.push({ target, message })
  const answer = answers.get(target.endpoint)
  if (answer === 'fail') return Promise.reject(new Error('push service unavailable'))
  return Promise.resolve(answer ?? 'sent')
}

function appWith(notifier: { publicKey: string; send: SendNotification } | null) {
  return createApp({
    log,
    requireUser,
    db,
    deleteIdentity: () => Promise.resolve(),
    generate: () => Promise.reject(new Error('no AI route here')),
    coach: {
      reserve: () => Promise.reject(new Error('no coach route here')),
      answer: () => Promise.reject(new Error('no coach route here')),
    },
    isAiMember: () => Promise.resolve(false),
    notifier,
    startRestAlarm: () => Promise.resolve(),
    startPlateauJob: () => Promise.resolve(),
    now: () => NOW,
  })
}
const app = appWith({ publicKey: PUBLIC_KEY, send })

afterAll(async () => {
  await pool.end()
})

const newUser = () => `user-${randomUUID()}`

function device(): NotificationSubscription {
  return {
    endpoint: `https://web.push.apple.com/${randomBytes(16).toString('base64url')}`,
    keys: {
      p256dh: randomBytes(65).toString('base64url'),
      auth: randomBytes(16).toString('base64url'),
    },
    appUrl: 'https://app.test/',
  }
}

function call(user: string, method: string, path: string, body?: unknown) {
  return app.request(`/api/notifications${path}`, {
    method,
    headers: { [TOKEN_HEADER]: `Bearer ${user}`, 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
}

const subscribe = (user: string, subscription: NotificationSubscription) =>
  call(user, 'PUT', '/subscription', subscription)

async function sendTest(user: string) {
  const res = await call(user, 'POST', '/test', { title: 'Test', body: 'It works' })
  expect(res.status).toBe(200)
  return notificationTestResponseSchema.parse(await res.json()).sent
}

const rowsOf = (user: string) =>
  db.select().from(pushSubscriptions).where(eq(pushSubscriptions.userId, user))

const sentTo = (subscription: NotificationSubscription) =>
  sent.filter((entry) => entry.target.endpoint === subscription.endpoint)

describe('/api/notifications', () => {
  it('gives the public key a device subscribes with', async () => {
    const res = await call(newUser(), 'GET', '/key')
    expect(res.status).toBe(200)
    expect(notificationKeyResponseSchema.parse(await res.json())).toEqual({
      publicKey: PUBLIC_KEY,
    })
  })

  it('answers notifications_unavailable on every route without a VAPID key', async () => {
    const res = await appWith(null).request('/api/notifications/key', {
      headers: { [TOKEN_HEADER]: `Bearer ${newUser()}` },
    })
    expect(res.status).toBe(503)
    expect(await res.json()).toMatchObject({ error: { code: 'notifications_unavailable' } })
  })

  it('stores a subscription and sends the test notification to it, opening Settings', async () => {
    const user = newUser()
    const phone = device()
    expect((await subscribe(user, phone)).status).toBe(204)
    expect(await rowsOf(user)).toHaveLength(1)

    expect(await sendTest(user)).toBe(1)
    expect(sentTo(phone).map((entry) => entry.message)).toEqual([
      {
        web_push: 8030,
        notification: { title: 'Test', body: 'It works', navigate: 'https://app.test/settings' },
      },
    ])
  })

  it("writes the server's own notifications in each device's language", async () => {
    const user = newUser()
    const english = device()
    const older = device()
    expect((await subscribe(user, { ...english, locale: 'zh' })).status).toBe(204)
    // The language switch registers the device again with the new language.
    expect((await subscribe(user, { ...english, locale: 'en' })).status).toBe(204)
    // An app from before the language was sent.
    expect((await subscribe(user, older)).status).toBe(204)
    const words = { zh: '晚上好', en: 'Good evening' }
    await notifyUser(
      db,
      send,
      log,
      user,
      (locale) => ({ title: words[locale], body: locale, path: '/' }),
      { ttlS: 60, urgency: 'normal' },
    )
    expect(sentTo(english).map(({ message }) => message.notification.title)).toEqual([
      'Good evening',
    ])
    expect(sentTo(older).map(({ message }) => message.notification.title)).toEqual(['晚上好'])
  })

  it('refuses an endpoint outside the known push services', async () => {
    const res = await subscribe(newUser(), { ...device(), endpoint: 'https://169.254.169.254/x' })
    expect(res.status).toBe(400)
  })

  it('refuses malformed device keys', async () => {
    const phone = device()
    const res = await subscribe(newUser(), { ...phone, keys: { ...phone.keys, auth: 'short' } })
    expect(res.status).toBe(400)
  })

  it("never sends to or removes another user's device", async () => {
    const alice = newUser()
    const bob = newUser()
    const phone = device()
    await subscribe(alice, phone)

    expect(await sendTest(bob)).toBe(0)
    expect(sentTo(phone)).toHaveLength(0)

    expect((await call(bob, 'POST', '/unsubscribe', { endpoint: phone.endpoint })).status).toBe(204)
    expect(await rowsOf(alice)).toHaveLength(1)
  })

  it('moves a device to the account signed in on it last', async () => {
    const alice = newUser()
    const bob = newUser()
    const phone = device()
    await subscribe(alice, phone)
    await subscribe(bob, phone)

    expect(await rowsOf(alice)).toHaveLength(0)
    expect(await rowsOf(bob)).toHaveLength(1)
  })

  it('removes a subscription when the device turns notifications off', async () => {
    const user = newUser()
    const phone = device()
    await subscribe(user, phone)
    await call(user, 'POST', '/unsubscribe', { endpoint: phone.endpoint })
    expect(await rowsOf(user)).toHaveLength(0)
  })

  it('deletes a device the push service reports gone and still reaches the others', async () => {
    const user = newUser()
    const [gone, failing, working] = [device(), device(), device()]
    answers.set(gone.endpoint, 'gone')
    answers.set(failing.endpoint, 'fail')
    for (const phone of [gone, failing, working]) await subscribe(user, phone)

    expect(await sendTest(user)).toBe(1)
    expect(sentTo(working)).toHaveLength(1)
    expect((await rowsOf(user)).map((row) => row.endpoint).sort()).toEqual(
      [failing.endpoint, working.endpoint].sort(),
    )
  })

  it('keeps the devices registered last, up to a limit', async () => {
    const user = newUser()
    const phones = Array.from({ length: DEVICES_PER_USER + 2 }, device)
    for (const [index, phone] of phones.entries()) {
      await saveSubscription(db, user, phone, new Date(NOW.getTime() + index * 1000))
    }
    expect((await rowsOf(user)).map((row) => row.endpoint).sort()).toEqual(
      phones
        .slice(2)
        .map((phone) => phone.endpoint)
        .sort(),
    )
  })

  it("removes the user's devices with the account", async () => {
    const user = newUser()
    await subscribe(user, device())
    const res = await app.request('/api/account', {
      method: 'DELETE',
      headers: { [TOKEN_HEADER]: `Bearer ${user}` },
    })
    expect(res.status).toBe(204)
    expect(await rowsOf(user)).toHaveLength(0)
  })
})
