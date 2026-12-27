import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type Page, test } from '@playwright/test'

import { eachFrame, places } from './frames.ts'
import { mealPhoto, signInAs } from './seed.ts'
import { createSiteServer } from './site-server.ts'

// What the AI screens do while an answer arrives (ROADMAP M7-36): the build
// with sign-in (scripts/build-sync.ts), and replies made up here, so no model
// is called. The tests run in Chinese, the language the export renders.
test.use({ locale: 'zh-CN', serviceWorkers: 'block' })
test.skip(
  !process.env.CI && !existsSync(join(import.meta.dirname, '../out-sync')),
  'out-sync is missing: run `pnpm --filter @gainframe/web build:sync` first',
)

let origin: string
let closeSite: () => Promise<void>

test.beforeAll(async () => {
  // Every API call is answered in the page, so nothing listens on this port.
  const site = createSiteServer({ build: 'sync', apiPort: 1 })
  await new Promise<void>((resolve) => site.listen(0, resolve))
  const address = site.address()
  if (address === null || typeof address === 'string') throw new Error('no port')
  origin = `http://localhost:${String(address.port)}`
  closeSite = async () => {
    site.closeAllConnections()
    await new Promise((resolve) => site.close(resolve))
  }
})

test.afterAll(() => closeSite())

async function openSignedIn(page: Page, path: string) {
  await page.route('**/api/**', (route) => route.fulfill({ status: 503, json: {} }))
  await page.goto(`${origin}/`)
  await signInAs(page, ['ai'])
  await page.goto(`${origin}${path}`)
}

test('the text of an answer keeps its place when the answer ends', async ({ page }) => {
  // A routed reply arrives whole, so this one is streamed inside the page.
  await page.addInitScript(() => {
    const realFetch = window.fetch.bind(window)
    const text = '你的卧推四周没有进步。\n\n每次多做一组。'
    const events = [
      { type: 'tool', name: 'get_workouts' },
      { type: 'text', text },
      { type: 'done', reply: { kind: 'answer', text }, model: 'fake', promptVersion: 1 },
    ]
    window.fetch = (input, init) => {
      if (input !== '/api/coach') return realFetch(input, init)
      const encoder = new TextEncoder()
      const body = new ReadableStream<Uint8Array>({
        async pull(controller) {
          await new Promise((resolve) => setTimeout(resolve, 300))
          const event = events.shift()
          if (event === undefined) controller.close()
          else controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`))
        },
      })
      return Promise.resolve(new Response(body))
    }
  })
  await openSignedIn(page, '/coach')
  const frames = await eachFrame(page, { selector: 'article p', text: '你的卧推' }, async () => {
    await page.getByRole('button', { name: '我最近蛋白质吃够了吗？' }).click()
    await expect(page.getByText('看了：训练记录')).toBeVisible()
  })
  expect(places(frames, 'top')).toHaveLength(1)
})

test('the photo and the meal types keep their place when the estimate arrives', async ({
  page,
}) => {
  // The sample has a protein target, so the screen says where the day stands.
  await page.goto(`${origin}/`)
  await page.getByRole('button', { name: '看示例数据' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
  await openSignedIn(page, '/food')
  await page.route('**/api/food/estimate', async (route) => {
    // The food table (a chunk of its own) has this long to load.
    await new Promise((resolve) => setTimeout(resolve, 1500))
    const [name, grams, confidence] = ['椰浆饭', 300, 'medium']
    const raw = { seen: name, entryId: null, grams, confidence, alternativeIds: [] }
    await route.fulfill({
      json: {
        dishName: null,
        photoIssue: null,
        items: [
          {
            name,
            entryId: null,
            grams,
            proteinG: 18,
            kcal: 640,
            nutrients: 'model',
            confidence,
            alternativeIds: [],
            raw: { ...raw, proteinPer100G: 6, kcalPer100G: 213 },
          },
        ],
        model: 'fake',
        promptVersion: 6,
      },
    })
  })
  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles({ name: 'meal.png', mimeType: 'image/png', buffer: mealPhoto })
  const dinner = page.getByRole('button', { name: '晚餐', exact: true })
  await expect(page.getByRole('status')).toBeVisible()
  await expect(dinner).toBeVisible()
  const frames = await eachFrame(page, { selector: 'main button', text: '晚餐' }, () =>
    expect(page.getByRole('button', { name: /^记入/ })).toBeVisible(),
  )
  // The save button, "记入晚餐", can name the meal type as well.
  const types = frames.map((boxes) => boxes.filter(({ text }) => text === '晚餐'))
  expect(places(types, 'top')).toHaveLength(1)

  // Once stored, the meal was counted twice until the Food tab opened.
  const after = await eachFrame(page, { selector: 'main p', text: '记入后今天' }, async () => {
    await page.getByRole('button', { name: /^记入/ }).click()
    await expect(page).toHaveURL(/\/food\/?$/)
  })
  expect(new Set(after.flat().map(({ text }) => text)).size).toBe(1)
})
