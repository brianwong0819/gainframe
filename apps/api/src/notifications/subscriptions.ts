import {
  DECLARATIVE_WEB_PUSH,
  DEFAULT_LOCALE,
  type Locale,
  localeSchema,
  type NotificationMessage,
  type NotificationSubscription,
} from '@gainframe/shared'
import { and, desc, eq, inArray } from 'drizzle-orm'

import type { Database } from '../db/client.ts'
import { pushSubscriptions } from '../db/schema.ts'
import { errorFields, type Logger } from '../log.ts'
import type { PushOptions, SendNotification } from './web-push.ts'

// Far more devices than one person uses. Every notification is sent to each of
// them, so without a limit one account could make each send as large as it likes.
export const DEVICES_PER_USER = 10

/**
 * Stores the device's subscription for the user. The endpoint identifies the
 * device, so a device signed in to another account moves to this user. Past
 * `DEVICES_PER_USER`, the ones registered longest ago are dropped.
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
    locale: subscription.locale ?? null,
    updatedAt: now.toISOString(),
  }
  await db
    .insert(pushSubscriptions)
    .values({ endpoint: subscription.endpoint, createdAt: values.updatedAt, ...values })
    .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: values })
  await db
    .delete(pushSubscriptions)
    .where(
      inArray(
        pushSubscriptions.endpoint,
        db
          .select({ endpoint: pushSubscriptions.endpoint })
          .from(pushSubscriptions)
          .where(eq(pushSubscriptions.userId, userId))
          .orderBy(desc(pushSubscriptions.updatedAt), desc(pushSubscriptions.createdAt))
          .offset(DEVICES_PER_USER),
      ),
    )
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

type NotificationText = Omit<NotificationMessage['notification'], 'navigate'> & { path: string }

/**
 * Sends one notification to each of the user's devices. The device's own
 * wording comes as text; the server's notifications come as a function of
 * each device's language. A device the push service no longer knows is
 * deleted; a failure for one device is logged and the others still get the
 * message.
 */
export async function notifyUser(
  db: Database,
  send: SendNotification,
  log: Logger,
  userId: string,
  notification: NotificationText | ((locale: Locale) => NotificationText),
  options: PushOptions,
): Promise<NotifyResult> {
  const devices = await db
    .select()
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.userId, userId))
  const result: NotifyResult = { sent: 0, gone: 0, failed: 0 }
  await Promise.all(
    devices.map(async (device) => {
      const locale = localeSchema.catch(DEFAULT_LOCALE).parse(device.locale)
      const { path, ...text } =
        typeof notification === 'function' ? notification(locale) : notification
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
