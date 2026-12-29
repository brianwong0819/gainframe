import { expect, test } from '@playwright/test'

// The page is opened in Safari right after a release, often to add its icon.
// From the precache it would be the previous release's page (L-161).
test.use({ serviceWorkers: 'allow' })

test('the service worker keeps no copy of the admin page', async ({ page }) => {
  await page.goto('/')
  const kept = await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    const names = await caches.keys()
    const requests = await Promise.all(names.map(async (name) => (await caches.open(name)).keys()))
    return requests.flat().map((request) => new URL(request.url).pathname)
  })
  expect(kept).toContain('/food.html')
  expect(kept.filter((path) => path.startsWith('/admin'))).toEqual([])
})
