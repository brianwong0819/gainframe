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

const shots: {
  name: string
  path: string
  cards: (page: Page) => Promise<Locator[]>
  // Where the picture stops, when it ends inside its last card.
  end?: (page: Page) => Locator
  // Room around the cards, for content that sits outside a card's corners.
  pad?: number
}[] = [
  {
    name: 'workout-card',
    path: '/workout',
    cards: async (page) => {
      await page.getByRole('button', { name: /^开始「|^Start / }).click()
      // An exercise whose last sets all hit the top of the range, so its card
      // says when the weight goes up. One exercise is open at a time, so each is
      // opened in turn until one says so.
      const hint = page.getByText(/做满 \d+ 次|hit \d+ reps/)
      const exercises = page.locator('[data-block]')
      await exercises.first().waitFor()
      for (const exercise of (await exercises.all()).slice(1)) {
        if (await hint.first().isVisible()) break
        await exercise.getByRole('button').first().click()
        await exercise.getByRole('list').waitFor()
      }
      await hint.first().waitFor()
      // Its sets fade in, later than usual because the page's clock stands still.
      await page.waitForFunction(() =>
        [...document.querySelectorAll('[data-opens]')].every(
          (part) => getComputedStyle(part).opacity === '1',
        ),
      )
      return [cardOf(hint)]
    },
  },
  {
    name: 'plateau',
    path: `/progress/exercise#${BENCH}`,
    cards: async (page) => {
      // The chart and the rule's advice; the AI paragraph under it is story 05's.
      const advice = page.getByText(/^怎么突破|^What to try/)
      await advice.first().waitFor()
      return [cardOf(page.getByText(/^(估算 1RM|Estimated 1RM) · /)), cardOf(advice)]
    },
    end: (page) => page.getByText(/为什么停滞$|Why it stalled$/).first(),
  },
  {
    name: 'coach',
    path: '/coach',
    cards: async (page) => {
      // The question and its answer card.
      const turn = page.locator('main article').first()
      await turn.waitFor()
      return [turn]
    },
    pad: 12,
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

const viewport = { width: 390, height: 844 }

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
        viewport,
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
        // A card stands alone in the picture: no tab bar, workout dock or sample notice over it.
        await page.addStyleTag({
          content: '.tab-bar, .dock-panel, [data-testid="demo-notice"] { display: none }',
        })
        await page.mouse.move(0, 0)
        // Charts draw in with `soft`; Reduce Motion fades them in 200 ms.
        await page.waitForTimeout(600)
        // A full-page screenshot resizes the page, which starts a chart's draw-in
        // again and can catch it without its line. The cards fit the screen, so
        // they are scrolled into it instead.
        const last = await cards.at(-1)?.boundingBox()
        if (last && last.y + last.height > viewport.height) {
          await cards[0]?.evaluate((card) => {
            window.scrollBy(0, card.getBoundingClientRect().top - 100)
          })
        }
        const boxes = await Promise.all(cards.map((card) => card.boundingBox()))
        const [first] = boxes
        if (first === undefined || first === null) throw new Error(`${shot.name}: no card`)
        const pad = shot.pad ?? 0
        const end = shot.end ? await shot.end(page).boundingBox() : null
        const top = Math.min(...boxes.map((box) => box?.y ?? Infinity)) - pad
        const bottom =
          end === null
            ? Math.max(...boxes.map((box) => (box ? box.y + box.height : 0))) + pad
            : end.y - 12
        const height = bottom - top
        if (top < 0 || bottom > viewport.height) throw new Error(`${shot.name}: off the screen`)
        const width = first.width + 2 * pad
        if (colorScheme === 'light') {
          sizes[`${shot.name}-${locale}`] = [Math.round(width), Math.round(height)]
        }
        await page.screenshot({
          path: path.join(out, `${shot.name}-${locale}-${colorScheme}.jpg`),
          type: 'jpeg',
          quality: 82,
          clip: { x: first.x - pad, y: top, width, height },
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
