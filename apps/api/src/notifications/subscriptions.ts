import {
  DECLARATIVE_WEB_PUSH,
  type NotificationMessage,
  type NotificationSubscription,
} from '@gainframe/shared'
import { and, eq } from 'drizzle-orm'

import type { Database } from '../db/client.ts'
import { pushSubscriptions } from '../db/schema.ts'
import { errorFields, type Logger } from '../log.ts'
import type { PushOptions, SendNotification } from './web-push.ts'

/**
 * Stores the device's subscription for the user. The endpoint identifies the
 * device, so a device signed in to another account moves to this user.
 */
export async function saveSubscription(
  db: Database,
  userId: string,
  subscription: NotificationSubscription,
  now: Date,
): Promise<void> {
  const values = {
    userId,
    p256dh: subscription.keys.p256dh,
    auth: subscription.keys.auth,
    appUrl: subscription.appUrl,
    updatedAt: now.toISOString(),
  }
  await db
    .insert(pushSubscriptions)
    .values({ endpoint: subscription.endpoint, createdAt: values.updatedAt, ...values })
    .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: values })
}

/** Removes the user's subscription for one device; another user's is left alone. */
export async function deleteSubscription(
  db: Database,
  userId: string,
  endpoint: string,
): Promise<void> {
  await db
    .delete(pushSubscriptions)
    .where(and(eq(pushSubscriptions.userId, userId), eq(pushSubscriptions.endpoint, endpoint)))
}

export interface NotifyResult {
  sent: number
  gone: number
  failed: number
}

/**
 * Sends one notification to each of the user's devices. A device the push
 * service no longer knows is deleted; a failure for one device is logged and
 * the others still get the message.
 */
export async function notifyUser(
  db: Database,
  send: SendNotification,
  log: Logger,
  userId: string,
  notification: Omit<NotificationMessage['notification'], 'navigate'> & { path: string },
  options: PushOptions,
): Promise<NotifyResult> {
  const devices = await db
    .select()
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.userId, userId))
  const result: NotifyResult = { sent: 0, gone: 0, failed: 0 }
  const { path, ...text } = notification
  await Promise.all(
    devices.map(async (device) => {
      const message: NotificationMessage = {
        web_push: DECLARATIVE_WEB_PUSH,
        notification: { ...text, navigate: new URL(path, device.appUrl).href },
      }
      try {
        const outcome = await send(device, message, options)
        result[outcome] += 1
        if (outcome === 'gone') await deleteSubscription(db, userId, device.endpoint)
      } catch (error) {
        result.failed += 1
        log.warn('notification not sent', errorFields(error))
      }
    }),
  )
  return result
}
