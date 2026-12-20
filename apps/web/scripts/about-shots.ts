import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { chromium, type Locator, type Page } from '@playwright/test'

import { z } from 'zod'

import { createSiteServer } from '../e2e/site-server.ts'

// Takes the intro page's pictures (/about, M7-02, M7-07) of the sample data
// (M7-01), in each language and colour scheme, into public/about/: each is
// the card a story is about, cut from its screen at 2x. Run after
// `pnpm --filter web build` whenever a pictured screen changes:
//   node scripts/about-shots.ts
// The sample is made up, so the pictures hold no personal data.

const BENCH = '00000000-0000-7000-8000-000000000001'

/** The group (`rounded-group`) that holds a locator, as a story pictures it. */
const cardOf = (locator: Locator) =>
  locator.first().locator('xpath=ancestor::*[contains(@class, "rounded-group")][1]')

const shots: { name: string; path: string; cards: (page: Page) => Promise<Locator[]> }[] = [
  {
    name: 'workout-card',
    path: '/workout',
    cards: async (page) => {
      await page.getByRole('button', { name: /^开始「|^Start / }).click()
      const name = page.getByText(/^(杠铃深蹲|Back squat)$/)
      await name.first().waitFor()
      return [cardOf(name)]
    },
  },
  {
    name: 'plateau',
    path: `/progress/exercise#${BENCH}`,
    cards: async (page) => {
      const advice = page.getByText(/^怎么突破|^What to try/)
      await advice.first().waitFor()
      return [cardOf(page.getByText(/^(估算 1RM|Estimated 1RM) · /)), cardOf(advice)]
    },
  },
  {
    name: 'coach',
    path: '/coach',
    cards: async (page) => {
      // The answer card; the question above it is the story's to tell.
      const turn = page.locator('main article').first()
      await turn.waitFor()
      return [cardOf(turn.locator('p').first())]
    },
  },
]

const locales = { zh: 'zh-CN', en: 'en-GB' } as const

// The pictures show today at 12:30 in Kuala Lumpur, whenever the script runs,
// so Today's usual foods are those of lunchtime.
const timezoneId = 'Asia/Kuala_Lumpur'
const today = new Intl.DateTimeFormat('en-CA', { timeZone: timezoneId }).format(new Date())
const lunchtime = new Date(`${today}T12:30:00+08:00`)

// Each picture's size in CSS pixels, by name and language, for the page's
// width and height attributes, so nothing shifts while it loads. Written for
// the light pictures; the dark ones are cut from the same cards.
const SIZES = path.join('src', 'features', 'about', 'media-sizes.json')
const sizes = z
  .record(z.string(), z.tuple([z.number(), z.number()]))
  .parse(existsSync(SIZES) ? JSON.parse(readFileSync(SIZES, 'utf8')) : {})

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
      for (const shot of shots) {
        await page.goto(shot.path)
        const cards = await shot.cards(page)
        // A card stands alone in the picture: no tab bar or sample notice over it.
        await page.addStyleTag({
          content: '.tab-bar, [data-testid="demo-notice"] { display: none }',
        })
        await page.mouse.move(0, 0)
        // Charts draw in with `soft`; Reduce Motion fades them in 200 ms.
        await page.waitForTimeout(600)
        const boxes = await Promise.all(cards.map((card) => card.boundingBox()))
        const scroll = await page.evaluate(() => window.scrollY)
        const top = Math.min(...boxes.map((box) => box?.y ?? Infinity))
        const bottom = Math.max(...boxes.map((box) => (box ? box.y + box.height : 0)))
        const [first] = boxes
        if (first === undefined || first === null) throw new Error(`${shot.name}: no card`)
        const height = bottom - top
        if (colorScheme === 'light')
          sizes[`${shot.name}-${locale}`] = [Math.round(first.width), Math.round(height)]
        await page.screenshot({
          path: path.join(out, `${shot.name}-${locale}-${colorScheme}.jpg`),
          type: 'jpeg',
          quality: 82,
          fullPage: true,
          clip: { x: first.x, y: top + scroll, width: first.width, height },
        })
      }
      await context.close()
    }
  }
  writeFileSync(SIZES, `${JSON.stringify(sizes, null, 2)}\n`)
} finally {
  await browser.close()
  server.close()
}
