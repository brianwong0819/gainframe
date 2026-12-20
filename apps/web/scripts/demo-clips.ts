import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { chromium, type BrowserContextOptions, type Page } from '@playwright/test'
import ffmpeg from 'ffmpeg-static'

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
}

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
  },
  {
    name: 'journey',
    path: '/progress',
    ready: (page) => page.locator('svg').first().waitFor(),
    play: async (page) => {
      await page.getByRole('link', { name: /从第一天起|Since day one/ }).click()
      await page.waitForTimeout(2500)
      await page.getByTestId('fun-fact-title').evaluate((title) => {
        window.scrollBy({ top: title.getBoundingClientRect().top - 200, behavior: 'smooth' })
      })
      await page.waitForTimeout(1800)
      await page.getByRole('button', { name: /^换一个|^Another/ }).click()
      await page.waitForTimeout(2200)
    },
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

const clipsOut = path.join('public', 'about')
const gifsOut = path.join('..', '..', 'docs', 'media')
mkdirSync(clipsOut, { recursive: true })
mkdirSync(gifsOut, { recursive: true })
const work = mkdtempSync(path.join(tmpdir(), 'demo-clips-'))

const port = Number(process.env.PORT ?? '4191')
const server = createSiteServer().listen(port)
// CHROMIUM_PATH points at a Chromium other than Playwright's own download.
const executablePath = process.env.CHROMIUM_PATH
const browser = await chromium.launch(executablePath === undefined ? {} : { executablePath })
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
        const page = await context.newPage()
        await page.goto(clip.path)
        await page.addStyleTag({ content: '[data-testid="demo-notice"] { display: none }' })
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
        await clip.play(page)
        const stoppedAt = Date.now() / 1000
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
        encode([
          ...input,
          ...['-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-crf', '28', '-an'],
          ...['-movflags', '+faststart', `${base}.mp4`],
        ])
        encode([...input, '-frames:v', '1', '-q:v', '4', `${base}.jpg`])
        if (colorScheme === 'light') {
          encode([
            ...input,
            '-vf',
            'fps=12,scale=360:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4',
            path.join(gifsOut, `${clip.name}-${locale}.gif`),
          ])
        }
      }
    }
  }
} finally {
  await browser.close()
  server.close()
  rmSync(work, { recursive: true, force: true })
}
