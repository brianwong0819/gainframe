import { z } from 'zod'

// Web Push (M5-01, RFC 8030). The browser's push service hands the device a
// subscription; the device registers it with the API, and the API sends
// notifications to it signed with the server's VAPID key (RFC 8292).

const base64url = (bytes: number) =>
  z
    .string()
    .length(Math.ceil((bytes * 4) / 3))
    .regex(/^[A-Za-z0-9_-]+$/)

// The push services of the browsers the app supports. The API sends a request
// to the endpoint a device registers, so any other host is refused: an
// arbitrary URL would let a caller make the API reach internal addresses.
// Apple's endpoints are on web.push.apple.com today; Apple documents
// *.push.apple.com.
const PUSH_SERVICE_HOST =
  /^(?:[a-z0-9-]+\.)*push\.apple\.com$|^fcm\.googleapis\.com$|^updates\.push\.services\.mozilla\.com$|^(?:[a-z0-9-]+\.)*notify\.windows\.com$/

// The app's own address, where a tap on a notification opens it: the site's
// origin over HTTPS with a trailing slash, or the local dev server.
const APP_URL = /^(?:https:\/\/[a-z0-9.-]+|http:\/\/localhost)(?::\d{1,5})?\/$/

// The app's languages. Chinese is the default: it is what the static export
// renders, and what a device whose languages include neither falls back to.
export const LOCALES = ['zh', 'en'] as const
export const localeSchema = z.enum(LOCALES)
export type Locale = z.infer<typeof localeSchema>
export const DEFAULT_LOCALE: Locale = 'zh'

// PUT /api/notifications/subscription: `PushSubscription.toJSON()` (its
// `expirationTime` is not used) plus the app's address and the device's
// language, which the server's own notifications (M5-03 nudges) are written
// in. An app from before M5-03 sends no language and gets Chinese.
export const notificationSubscriptionSchema = z.object({
  endpoint: z.url({ protocol: /^https$/, hostname: PUSH_SERVICE_HOST }).max(2048),
  keys: z.object({
    // The device's P-256 public key, uncompressed (65 bytes).
    p256dh: base64url(65),
    // The authentication secret (16 bytes).
    auth: base64url(16),
  }),
  appUrl: z.string().regex(APP_URL),
  locale: localeSchema.optional(),
})

// POST /api/notifications/unsubscribe. A POST, not a DELETE with a body:
// CloudFront signs the bodies of PUT and POST requests (ADR-0002).
export const notificationUnsubscribeSchema = z.object({
  endpoint: notificationSubscriptionSchema.shape.endpoint,
})

// GET /api/notifications/key: the VAPID public key the device subscribes with
// (`applicationServerKey`), uncompressed and base64url-encoded.
export const notificationKeyResponseSchema = z.object({ publicKey: base64url(65) })

// POST /api/notifications/test: the device sends its own wording from the
// i18n catalog, so the server holds no user-facing text.
export const notificationTestRequestSchema = z.object({
  title: z.string().min(1).max(80),
  body: z.string().min(1).max(200),
})

// PUT /api/notifications/rest (M5-02): the running rest's end, sent by the
// device when a rest starts, moves or ends, so the server can push "rest
// over" to the lock screen at that second. `endsAt` null cancels it. The
// wording comes from the device's catalog, like the test notification's.
export const restAlarmRequestSchema = z.union([
  z.object({
    endsAt: z.iso.datetime(),
    title: notificationTestRequestSchema.shape.title,
    body: notificationTestRequestSchema.shape.body,
  }),
  z.object({ endsAt: z.null() }),
])

// How many of the user's devices the push services accepted the message for.
export const notificationTestResponseSchema = z.object({ sent: z.int().min(0) })

// The payload of every notification, in WebKit's Declarative Web Push format:
// Safari 18.4 and later show it even if the service worker fails, and the
// service worker (src/sw/sw.ts) shows the same fields everywhere else.
export const DECLARATIVE_WEB_PUSH = 8030

export const notificationMessageSchema = z.object({
  web_push: z.literal(DECLARATIVE_WEB_PUSH),
  notification: z.object({
    title: z.string().min(1),
    body: z.string(),
    navigate: z.url(),
  }),
})

export type NotificationSubscription = z.infer<typeof notificationSubscriptionSchema>
export type NotificationUnsubscribe = z.infer<typeof notificationUnsubscribeSchema>
export type NotificationKeyResponse = z.infer<typeof notificationKeyResponseSchema>
export type NotificationTestRequest = z.infer<typeof notificationTestRequestSchema>
export type NotificationTestResponse = z.infer<typeof notificationTestResponseSchema>
export type RestAlarmRequest = z.infer<typeof restAlarmRequestSchema>
export type NotificationMessage = z.infer<typeof notificationMessageSchema>
