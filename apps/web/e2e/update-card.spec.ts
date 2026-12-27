import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { expect, test } from '@playwright/test'

import { signInAs } from './seed.ts'
import { createSiteServer } from './site-server.ts'

// ROADMAP M7-31: an app too old for the server, with the new release already
// downloaded, offers the update once. The page is the `sync` build (sign-in
// configured, see scripts/build-sync.ts); the server's refusal is stubbed.
test.use({ locale: 'zh-CN' })

let origin: string | undefined
let closeSite: (() => Promise<void>) | undefined

test.beforeAll(async () => {
  if (!existsSync(join(import.meta.dirname, '../out-sync'))) {
    if (process.env.CI) throw new Error('out-sync is missing: run build:sync first')
    return
  }
  // Every /api request is answered by the test, so nothing is forwarded.
  const site = createSiteServer({ build: 'sync', apiPort: 0 })
  await new Promise<void>((resolve) => site.listen(0, resolve))
  const address = site.address()
  if (address === null || typeof address === 'string') throw new Error('no port')
  origin = `http://localhost:${String(address.port)}`
  closeSite = async () => {
    site.closeAllConnections()
    await new Promise((resolve) => site.close(resolve))
  }
})

test.afterAll(async () => {
  await closeSite?.()
})

test('offers a waiting release once, also when backup asks for it', async ({ page }) => {
  test.skip(origin === undefined, 'needs out-sync (pnpm --filter @gainframe/web build:sync)')
  // The tests block service workers, so this stands in a registration whose
  // new release is already waiting.
  await page.addInitScript(() => {
    const registration = {
      waiting: { postMessage: () => undefined },
      installing: null,
      addEventListener: () => undefined,
      update: () => Promise.resolve(),
    }
    Object.defineProperty(navigator, 'serviceWorker', {
      value: {
        controller: {},
        ready: Promise.resolve(registration),
        register: () => Promise.resolve(registration),
        addEventListener: () => undefined,
      },
    })
  })
  await page.route('**/api/**', (route) =>
    route.fulfill({
      status: 426,
      json: { error: { code: 'update_required', message: 'Update', requestId: 'e2e' } },
    }),
  )
  const update = page.getByRole('button', { name: '更新', exact: true })

  await page.goto(`${origin ?? ''}/`)
  await expect(page.getByText('有新版本')).toBeVisible()
  await expect(update).toHaveCount(1)

  await signInAs(page, [])
  await page.reload()
  await expect(page.getByText('需要更新 App')).toBeVisible()
  await expect(page.getByText('有新版本')).toHaveCount(0)
  await expect(update).toHaveCount(1)
})
