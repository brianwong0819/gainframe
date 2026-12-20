import { mkdirSync } from 'node:fs'
import path from 'node:path'

import { chromium, type Page } from '@playwright/test'

import { createSiteServer } from '../e2e/site-server.ts'

// Takes the intro page's screenshots (/about, M7-02) of the sample data
// (M7-01), in each language and colour scheme, into public/about/. Run after
// `pnpm --filter web build` whenever a pictured screen changes:
//   node scripts/about-shots.ts
// The sample is made up, so the pictures hold no personal data.

const BENCH = '00000000-0000-7000-8000-000000000001'

const shots: { name: string; path: string; ready: (page: Page) => Promise<unknown> }[] = [
  { name: 'today', path: '/', ready: (page) => page.getByTestId('demo-notice').waitFor() },
  { name: 'progress', path: '/progress', ready: (page) => page.locator('svg').first().waitFor() },
  {
    name: 'plateau',
    path: `/progress/exercise#${BENCH}`,
    ready: (page) => page.locator('svg').first().waitFor(),
  },
  { name: 'food', path: '/food', ready: (page) => page.locator('main li').first().waitFor() },
]

const locales = { zh: 'zh-CN', en: 'en-GB' } as const

// The pictures show today at 12:30 in Kuala Lumpur, whenever the script runs,
// so the two foods logged below carry a lunchtime rather than the run's clock.
const timezoneId = 'Asia/Kuala_Lumpur'
const today = new Intl.DateTimeFormat('en-CA', { timeZone: timezoneId }).format(new Date())
const lunchtime = new Date(`${today}T12:30:00+08:00`)

const out = path.join('public', 'about')
mkdirSync(out, { recursive: true })

const port = Number(process.env.PORT ?? '4190')
const server = createSiteServer().listen(port)
// CHROMIUM_PATH points at a Chromium other than Playwright's own download.
const executablePath = process.env.CHROMIUM_PATH
const browser = await chromium.launch(executablePath === undefined ? {} : { executablePath })
try {
  for (const [locale, browserLocale] of Object.entries(locales)) {
    for (const colorScheme of ['light', 'dark'] as const) {
      const context = await browser.newContext({
        baseURL: `http://localhost:${String(port)}`,
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        locale: browserLocale,
        colorScheme,
        reducedMotion: 'reduce',
        serviceWorkers: 'block',
        timezoneId,
      })
      await context.clock.setFixedTime(lunchtime)
      const page = await context.newPage()
      await page.goto('/')
      await page.getByRole('button', { name: /示例数据|sample data/i }).click()
      await page.getByTestId('demo-notice').waitFor()
      // Log two of the usual foods, as a user would by midday, so Today and
      // Food show a day in progress rather than an empty one.
      const logPortion = page.getByRole('button', { name: /^记一份|^Log a portion/ })
      for (let logged = 0; logged < 2; logged += 1) {
        await logPortion.first().click()
        await page.waitForTimeout(800)
      }
      for (const shot of shots) {
        await page.goto(shot.path)
        await shot.ready(page)
        // A real user's screen has no sample notice; it would take the top of the picture.
        await page.mouse.move(0, 0)
        await page.addStyleTag({ content: '[data-testid="demo-notice"] { display: none }' })
        // Charts draw in with `soft`; Reduce Motion fades them in 200 ms.
        await page.waitForTimeout(600)
        await page.screenshot({
          path: path.join(out, `${shot.name}-${locale}-${colorScheme}.jpg`),
          type: 'jpeg',
          quality: 78,
        })
      }
      await context.close()
    }
  }
} finally {
  await browser.close()
  server.close()
}
