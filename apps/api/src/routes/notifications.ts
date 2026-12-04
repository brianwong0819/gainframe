import {
  type NotificationKeyResponse,
  notificationSubscriptionSchema,
  notificationTestRequestSchema,
  type NotificationTestResponse,
  notificationUnsubscribeSchema,
  restAlarmRequestSchema,
} from '@gainframe/shared'
import { type Context, Hono } from 'hono'

import type { AppEnv } from '../context.ts'
import type { Database } from '../db/client.ts'
import { errorBody } from '../error-body.ts'
import { setRestAlarm, type StartRestAlarm } from '../notifications/rest-alarm.ts'
import { deleteSubscription, notifyUser, saveSubscription } from '../notifications/subscriptions.ts'
import type { Notifier } from '../notifications/web-push.ts'

// A test notification is worth nothing after a minute.
const TEST_OPTIONS = { ttlS: 60, urgency: 'high' } as const

function signedInUser(c: Context<AppEnv>): string {
  const { userId } = c.var
  if (userId === undefined) throw new Error('notification route reached without requireUser')
  return userId
}

const invalid = (c: Context<AppEnv>) =>
  c.json(errorBody('invalid_request', 'Invalid notification request', c.var.requestId), 400)

// Web Push (M5-01): the key a device subscribes with, its subscription, a
// test notification to the user's devices, and the end of the running rest
// (M5-02). The user comes from the token.
export function notificationRoutes(
  db: Database,
  notifier: Notifier,
  startRestAlarm: StartRestAlarm,
  now: () => Date = () => new Date(),
) {
  if (notifier === null) {
    return new Hono<AppEnv>().all('*', (c) =>
      c.json(
        errorBody('notifications_unavailable', 'Notifications are not set up', c.var.requestId),
        503,
      ),
    )
  }

  return new Hono<AppEnv>()
    .get('/key', (c) => {
      const body: NotificationKeyResponse = { publicKey: notifier.publicKey }
      return c.json(body)
    })
    .put('/subscription', async (c) => {
      const request = notificationSubscriptionSchema.safeParse(
        await c.req.json().catch(() => undefined),
      )
      if (!request.success) return invalid(c)
      await saveSubscription(db, signedInUser(c), request.data, now())
      return c.body(null, 204)
    })
    .post('/unsubscribe', async (c) => {
      const request = notificationUnsubscribeSchema.safeParse(
        await c.req.json().catch(() => undefined),
      )
      if (!request.success) return invalid(c)
      await deleteSubscription(db, signedInUser(c), request.data.endpoint)
      return c.body(null, 204)
    })
    .post('/test', async (c) => {
      const request = notificationTestRequestSchema.safeParse(
        await c.req.json().catch(() => undefined),
      )
      if (!request.success) return invalid(c)
      const result = await notifyUser(
        db,
        notifier.send,
        c.var.log,
        signedInUser(c),
        { ...request.data, path: '/settings' },
        TEST_OPTIONS,
      )
      c.var.log.info('test notification', { ...result })
      const body: NotificationTestResponse = { sent: result.sent }
      return c.json(body)
    })
    .put('/rest', async (c) => {
      const request = restAlarmRequestSchema.safeParse(await c.req.json().catch(() => undefined))
      if (!request.success) return invalid(c)
      const result = await setRestAlarm(db, startRestAlarm, signedInUser(c), request.data, now())
      if (result === 'too_far') return invalid(c)
      c.var.log.info('rest alarm', { result })
      return c.body(null, 204)
    })
}
