// Lock-screen notifications (M5-01): the device's Web Push subscription and
// its registration with the API (`/api/notifications`, ADR-0010). Safari
// allows Web Push only in a web app added to the Home Screen, and asks for
// permission only from a tap; every push shows a notification (src/sw/sw.ts).
import {
  type Locale,
  notificationKeyResponseSchema,
  type NotificationSubscription,
  notificationSubscriptionSchema,
  notificationTestResponseSchema,
} from '@gainframe/shared'
import { z } from 'zod'

import type { ApiClient } from '@/api/client'

// What this browser allows. needsInstall: iOS Safari in a tab, where push
// exists only after Add to Home Screen. denied: the user refused permission,
// which only the system settings can undo.
export type PushSupport = 'unsupported' | 'needsInstall' | 'denied' | 'available'

/** What the browser allows, from the APIs it exposes. */
export function pushSupport(scope: {
  // `navigator.standalone`, which only Safari on iOS and iPadOS has: false in a
  // tab, true in a Home Screen app.
  standalone: unknown
  hasPushManager: boolean
  permission: NotificationPermission | null
}): PushSupport {
  const inSafariTab = scope.standalone === false
  if (!scope.hasPushManager || scope.permission === null) {
    return inSafariTab ? 'needsInstall' : 'unsupported'
  }
  return scope.permission === 'denied' ? 'denied' : 'available'
}

export function currentPushSupport(): PushSupport {
  return pushSupport({
    standalone: 'standalone' in navigator ? navigator.standalone : undefined,
    hasPushManager: 'PushManager' in window && 'serviceWorker' in navigator,
    permission: 'Notification' in window ? Notification.permission : null,
  })
}

/**
 * The device's subscription, or null when notifications are off here or no
 * service worker is registered (`next dev`, the e2e build).
 */
export async function currentSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration()
  return registration === undefined ? null : registration.pushManager.getSubscription()
}

function forApi(subscription: PushSubscription, locale: Locale): NotificationSubscription {
  return notificationSubscriptionSchema.parse({
    ...subscription.toJSON(),
    appUrl: `${window.location.origin}/`,
    locale,
  })
}

/** The key a subscription is made with; fetched before the tap, see `turnOn`. */
export async function fetchServerKey(api: ApiClient): Promise<Uint8Array<ArrayBuffer>> {
  const { publicKey } = await api.request(notificationKeyResponseSchema, {
    method: 'GET',
    path: '/api/notifications/key',
  })
  const binary = atob(publicKey.replaceAll('-', '+').replaceAll('_', '/'))
  return Uint8Array.from(binary, (char) => char.charCodeAt(0))
}

/**
 * Asks for permission and subscribes. Called from the tap itself, and asks
 * first: Safari grants the prompt only to a user gesture, so nothing may be
 * awaited before it. Returns false when the user refused.
 */
export async function turnOn(
  api: ApiClient,
  serverKey: Uint8Array<ArrayBuffer>,
  locale: Locale,
): Promise<boolean> {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return false
  const registration = await navigator.serviceWorker.ready
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: serverKey,
  })
  await register(api, subscription, locale)
  return true
}

/**
 * Sends the device's subscription to the API again (an account change, a lost
 * row, a language change: the server writes its own notifications in it).
 */
export async function register(
  api: ApiClient,
  subscription: PushSubscription,
  locale: Locale,
): Promise<void> {
  await api.request(z.undefined(), {
    method: 'PUT',
    path: '/api/notifications/subscription',
    body: forApi(subscription, locale),
  })
}

/**
 * Removes the subscription here, then on the server. If the server call fails,
 * its row is deleted at the next send, when the push service reports the
 * endpoint gone.
 */
export async function turnOff(api: ApiClient, subscription: PushSubscription): Promise<void> {
  const { endpoint } = subscription
  await subscription.unsubscribe()
  await api.request(z.undefined(), {
    method: 'POST',
    path: '/api/notifications/unsubscribe',
    body: { endpoint },
  })
}

/** Sends a test notification to the user's devices; returns how many accepted it. */
export async function sendTest(
  api: ApiClient,
  text: { title: string; body: string },
): Promise<number> {
  const { sent } = await api.request(notificationTestResponseSchema, {
    method: 'POST',
    path: '/api/notifications/test',
    body: text,
  })
  return sent
}

/**
 * Stops this device's notifications before sign-out, so the next account's
 * phone does not get the previous one's. Signing out is never refused, so a
 * failure is recorded and sign-out goes on; the server's row is then removed
 * at the next send, when the push service reports the endpoint gone.
 */
export async function forgetDevice(api: ApiClient): Promise<void> {
  if (currentPushSupport() !== 'available') return
  const subscription = await currentSubscription()
  if (subscription !== null) await turnOff(api, subscription)
}
