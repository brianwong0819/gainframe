import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { chromium, type BrowserContextOptions, type Locator, type Page } from '@playwright/test'
import ffmpeg from 'ffmpeg-static'

import { z } from 'zod'

import { createSiteServer } from '../e2e/site-server.ts'

// Records the intro page's clips (/about, M7-07) of the sample data (M7-01):
// an MP4 and a poster per language and colour scheme into public/about/, and
// a light GIF per language into docs/media/ for the README. Run after
// `pnpm --filter web build` whenever a recorded screen changes:
//   node scripts/demo-clips.ts
// The sample is made up, so the clips hold no personal data.

interface Clip {
  name: string
  path: string
  // Waits for the screen, and leaves it where the clip starts.
  ready: (page: Page) => Promise<unknown>
  play: (page: Page) => Promise<unknown>
  // The card the clip is cut to, for a story; the hero's clip is the whole screen.
  card?: (page: Page) => Locator
  // The frame shown while the clip loads: the hero waits on its last one.
  poster: 'first' | 'last'
}

/** The group (`rounded-group`) that holds a locator, as a story pictures it. */
const cardOf = (locator: Locator) =>
  locator.first().locator('xpath=ancestor::*[contains(@class, "rounded-group")][1]')

const START = /^开始「|^Start /
const LOG_PORTION = /^记一份|^Log a portion/

const clips: Clip[] = [
  {
    name: 'workout',
    path: '/workout',
    ready: (page) => page.getByRole('button', { name: START }).waitFor(),
    play: async (page) => {
      await page.getByRole('button', { name: START }).click()
      await page.waitForTimeout(1500)
      await page
        .locator('.set-panel')
        .getByRole('button', { name: /^完成|^Complete/ })
        .click()
      await page.waitForTimeout(3500)
    },
    poster: 'last',
  },
  {
    name: 'protein',
    path: '/',
    ready: async (page) => {
      await page.getByRole('button', { name: LOG_PORTION }).first().waitFor()
      // The protein card at the top, rather than last week's report.
      await page
        .getByText(/^还差$|^To go$/)
        .first()
        .evaluate((label) => {
          window.scrollBy(0, label.getBoundingClientRect().top - 110)
        })
    },
    play: async (page) => {
      await page.getByRole('button', { name: LOG_PORTION }).first().click()
      await page.waitForTimeout(2500)
    },
    card: (page) => cardOf(page.getByText(/^还差$|^To go$/)),
    poster: 'first',
  },
  {
    name: 'muscles',
    path: '/progress/volume',
    ready: async (page) => {
      const heading = page.locator('#muscles-heading')
      await heading.waitFor()
      await heading.evaluate((element) => {
        window.scrollBy(0, element.getBoundingClientRect().top - 70)
      })
    },
    play: async (page) => {
      for (const muscle of ['chest', 'back', 'quads']) {
        // The figure's paths never count as stable to Playwright, and a
        // path's box may cover its neighbours: find a point the path owns.
        const point = await page.evaluate((name) => {
          for (const path of document.querySelectorAll(`path[data-muscle="${name}"]`)) {
            const box = path.getBoundingClientRect()
            for (let y = 0.3; y < 0.8; y += 0.1) {
              for (let x = 0.3; x < 0.8; x += 0.1) {
                const at = { x: box.left + box.width * x, y: box.top + box.height * y }
                if (document.elementFromPoint(at.x, at.y) === path) return at
              }
            }
          }
          return null
        }, muscle)
        if (point === null) throw new Error(`no ${muscle} on the figure`)
        await page.mouse.click(point.x, point.y)
        await page.waitForTimeout(1300)
      }
    },
    card: (page) => cardOf(page.locator('svg.muscle-map')),
    poster: 'first',
  },
  {
    name: 'journey',
    path: '/progress/journey',
    ready: async (page) => {
      const title = page.getByTestId('fun-fact-title')
      await title.waitFor()
      await title.evaluate((element) => {
        window.scrollBy(0, element.getBoundingClientRect().top - 200)
      })
    },
    play: async (page) => {
      for (let tap = 0; tap < 2; tap += 1) {
        await page.getByRole('button', { name: /^换一个|^Another/ }).click()
        await page.waitForTimeout(2200)
      }
    },
    card: (page) => cardOf(page.getByTestId('fun-fact-title')),
    poster: 'first',
  },
]

// A touch mark where each tap lands, so a viewer sees what was pressed.
const TOUCH_MARK = `
addEventListener('pointerdown', (event) => {
  const mark = document.createElement('div')
  mark.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;background:rgb(128 128 128 / 0.45);transition:opacity 400ms ease-out,transform 400ms ease-out;left:' + event.clientX + 'px;top:' + event.clientY + 'px'
  document.body.append(mark)
  requestAnimationFrame(() => requestAnimationFrame(() => { mark.style.opacity = '0'; mark.style.transform = 'scale(1.6)' }))
  setTimeout(() => mark.remove(), 500)
}, true)
`

const locales = { zh: 'zh-CN', en: 'en-GB' } as const

// Today at 12:30 in Kuala Lumpur, as in scripts/about-shots.ts: Today's usual
// foods are those of lunchtime whenever the script runs.
const timezoneId = 'Asia/Kuala_Lumpur'
const today = new Intl.DateTimeFormat('en-CA', { timeZone: timezoneId }).format(new Date())
const lunchtime = new Date(`${today}T12:30:00+08:00`)

if (ffmpeg === null) throw new Error('ffmpeg-static has no binary for this platform')
const ffmpegPath = ffmpeg
const encode = (args: string[]) => execFileSync(ffmpegPath, ['-loglevel', 'error', '-y', ...args])

// Each picture's size in CSS pixels, by name and language, for the page's
// width and height attributes, so nothing shifts while it loads. Written for
// the light pictures; the dark ones are cut from the same cards.
const SIZES = path.join('src', 'features', 'about', 'media-sizes.json')
const sizes = z
  .record(z.string(), z.tuple([z.number(), z.number()]))
  .parse(existsSync(SIZES) ? JSON.parse(readFileSync(SIZES, 'utf8')) : {})

const clipsOut = path.join('public', 'about')
const gifsOut = path.join('..', '..', 'docs', 'media')
mkdirSync(clipsOut, { recursive: true })
mkdirSync(gifsOut, { recursive: true })
const work = mkdtempSync(path.join(tmpdir(), 'demo-clips-'))

const port = Number(process.env.PORT ?? '4191')
const server = createSiteServer().listen(port)
// CHROMIUM_PATH points at a Chromium other than Playwright's own download.
const executablePath = process.env.CHROMIUM_PATH
const browser = await chromium.launch({
  ...(executablePath === undefined ? {} : { executablePath }),
  // Screencast frames follow the browser's own scale, not the page's emulated one.
  args: ['--force-device-scale-factor=2'],
})
try {
  for (const [locale, browserLocale] of Object.entries(locales)) {
    for (const colorScheme of ['light', 'dark'] as const) {
      const options: BrowserContextOptions = {
        baseURL: `http://localhost:${String(port)}`,
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        locale: browserLocale,
        colorScheme,
        serviceWorkers: 'block',
        timezoneId,
      }
      // Each clip starts from the same freshly loaded sample.
      const setup = await browser.newContext(options)
      await setup.clock.install({ time: lunchtime })
      const setupPage = await setup.newPage()
      await setupPage.goto('/')
      await setupPage.getByRole('button', { name: /示例数据|sample data/i }).click()
      await setupPage.getByTestId('demo-notice').waitFor()
      const storageState = await setup.storageState({ indexedDB: true })
      await setup.close()

      for (const clip of clips) {
        const context = await browser.newContext({ ...options, storageState })
        await context.clock.install({ time: lunchtime })
        await context.addInitScript(TOUCH_MARK)
        // "Since day one" picks its fact at random; every recording of a clip
        // shows the same ones, so light and dark are cut to the same card.
        await context.addInitScript('Math.random = () => 0')
        const page = await context.newPage()
        await page.goto(clip.path)
        await page.addStyleTag({
          content: `[data-testid="demo-notice"]${clip.card ? ', .tab-bar' : ''} { display: none }`,
        })
        await clip.ready(page)
        await page.waitForTimeout(800)

        // Chromium's screencast sends a frame whenever the screen changes, with
        // its time; each frame is held until the next one.
        const cdp = await context.newCDPSession(page)
        const frames: { time: number; data: string }[] = []
        cdp.on('Page.screencastFrame', (frame) => {
          frames.push({ time: frame.metadata.timestamp ?? 0, data: frame.data })
          void cdp.send('Page.screencastFrameAck', { sessionId: frame.sessionId })
        })
        await cdp.send('Page.startScreencast', {
          format: 'jpeg',
          quality: 90,
          maxWidth: 780,
          maxHeight: 1688,
        })
        await page.waitForTimeout(800)
        const before = clip.card ? await clip.card(page).boundingBox() : null
        await clip.play(page)
        const stoppedAt = Date.now() / 1000
        const after = clip.card ? await clip.card(page).boundingBox() : null
        await cdp.send('Page.stopScreencast')
        await context.close()

        const dir = path.join(work, `${clip.name}-${locale}-${colorScheme}`)
        mkdirSync(dir)
        let list = ''
        frames.forEach((frame, index) => {
          const file = `${String(index).padStart(4, '0')}.jpg`
          writeFileSync(path.join(dir, file), Buffer.from(frame.data, 'base64'))
          const end = frames[index + 1]?.time ?? stoppedAt
          list += `file '${file}'\nduration ${String(end - frame.time)}\n`
          // The concat demuxer drops the last duration unless its file is listed again.
          if (index === frames.length - 1) list += `file '${file}'\n`
        })
        const listFile = path.join(dir, 'list.txt')
        writeFileSync(listFile, list)

        const base = path.join(clipsOut, `clip-${clip.name}-${locale}-${colorScheme}`)
        const input = ['-f', 'concat', '-safe', '0', '-i', listFile]
        // A story's clip is cut to its card at its tallest, within the screen.
        const screenHeight = options.viewport?.height ?? 844
        const size: [number, number] =
          before === null || after === null
            ? [390, screenHeight]
            : [
                Math.floor(before.width),
                Math.floor(
                  Math.min(
                    Math.max(before.y + before.height, after.y + after.height),
                    screenHeight,
                  ) - before.y,
                ),
              ]
        if (colorScheme === 'light') sizes[`clip-${clip.name}-${locale}`] = size
        const crop =
          before === null || after === null
            ? ''
            : `crop=${String(2 * size[0])}:${String(2 * size[1])}:${String(
                2 * Math.floor(before.x),
              )}:${String(2 * Math.floor(before.y))},`
        encode([
          ...input,
          ...['-vf', `${crop}fps=30,format=yuv420p`, '-c:v', 'libx264', '-crf', '28', '-an'],
          ...['-movflags', '+faststart', `${base}.mp4`],
        ])
        const poster = clip.poster === 'last' ? ['-sseof', '-0.1'] : []
        encode([...poster, '-i', `${base}.mp4`, '-frames:v', '1', '-q:v', '4', `${base}.jpg`])
        if (colorScheme === 'light') {
          encode([
            ...input,
            '-vf',
            `${crop}fps=12,scale=360:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4`,
            path.join(gifsOut, `${clip.name}-${locale}.gif`),
          ])
        }
      }
    }
  }
  writeFileSync(SIZES, `${JSON.stringify(sizes, null, 2)}\n`)
} finally {
  await browser.close()
  server.close()
  rmSync(work, { recursive: true, force: true })
}
