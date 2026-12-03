import { notificationMessageSchema } from '@gainframe/shared'
import { type PrecacheEntry, Serwist } from 'serwist'
import { z } from 'zod'

declare const self: ServiceWorkerGlobalScope & {
  // Replaced with this release's file list by scripts/build-sw.ts.
  __SW_MANIFEST: (PrecacheEntry | string)[]
}

// Precaches every file of the static export, so the app opens offline.
// Nothing else is cached: API requests always go to the network.
// No skipWaiting: a new release takes over once every window of the previous
// one is closed, so an open page never mixes files from two releases, or when
// the user taps "Update" (src/pwa/update.ts): Serwist then calls skipWaiting on
// a `SKIP_WAITING` message.
//
// A client-side navigation fetches the page's RSC payload (`summary.txt`) with
// an `_rsc` cache-busting parameter. The precache keys have no parameters, so
// without ignoring it every offline navigation missed the precache, failed, and
// Next fell back to loading the whole page.
const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  precacheOptions: { ignoreURLParametersMatching: [/^_rsc$/] },
})

serwist.addEventListeners()

const navigateSchema = z.object({ navigate: z.url() })

function parseJson(text: string | undefined): unknown {
  if (text === undefined) return undefined
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

// Web Push (M5-01, ADR-0010). Safari revokes a subscription whose push shows
// no notification, so every push shows one: the payload's, or the app's name
// for a payload that fails its schema. Safari 18.4 and later can show the
// same declarative payload without this handler.
self.addEventListener('push', (event) => {
  const parsed = notificationMessageSchema.safeParse(parseJson(event.data?.text()))
  const { title, body, navigate } = parsed.success
    ? parsed.data.notification
    : { title: 'Gainframe', body: '', navigate: self.location.origin }
  event.waitUntil(self.registration.showNotification(title, { body, data: { navigate } }))
})

// A tap opens the page the notification names, in the app's window if one
// is open. Only a page of this app: any other address opens the app's start.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = navigateSchema.safeParse(event.notification.data)
  const url =
    target.success && new URL(target.data.navigate).origin === self.location.origin
      ? target.data.navigate
      : self.location.origin
  event.waitUntil(
    self.clients.matchAll({ type: 'window' }).then(async (windows) => {
      const open = windows[0]
      if (open === undefined) {
        await self.clients.openWindow(url)
        return
      }
      await open.focus()
      await open.navigate(url)
    }),
  )
})
