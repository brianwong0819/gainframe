import { expect, type Page, test } from '@playwright/test'

import { DAY_MS, put, uuidv7 } from './seed'

// DIAGNOSTIC ONLY, never merged: what is left of a reading's cost.
test.use({ locale: 'zh-CN' })
const POINTS = 30

async function seedWeighIns(page: Page) {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
  const now = Date.now()
  const rows = Array.from({ length: POINTS }, (_, index) => {
    const at = new Date(now - (POINTS - 1 - index) * DAY_MS)
    const instant = at.toISOString()
    return {
      id: uuidv7(at.getTime()), userId: null, createdAt: instant, updatedAt: instant, deletedAt: null,
      measuredAt: instant, localDate: at.toLocaleDateString('en-CA'),
      weightKg: Math.round((62 + index * 0.04 + (index % 3) * 0.2) * 10) / 10,
      bodyFatPct: null, skeletalMuscleKg: null, fatMassKg: null, source: 'manual',
    }
  })
  await put(page, { bodyMetrics: rows })
}

const stats = (frames: number[]) => {
  const kept = frames.slice(4).sort((a, b) => a - b)
  const at = (q: number) => (kept[Math.floor(kept.length * q)] ?? 0).toFixed(0)
  return `p50=${at(0.5)} p80=${at(0.8)} p95=${at(0.95)} max=${at(0.999)} n=${String(kept.length)}`
}

test('diagnose', async ({ page }) => {
  await seedWeighIns(page)
  await page.getByRole('link', { name: /^进度/ }).click()
  await page.getByRole('link', { name: /体重 · 7 日平均/ }).click()
  await expect(page).toHaveURL(/\/progress\/weight$/)
  const card = page.locator('section').filter({ has: page.getByRole('img', { name: /体重趋势/ }) })
  await expect(card.getByRole('heading')).toHaveText('今天 · 7 日平均')
  const box = await card.locator('[data-chart-touch]').boundingBox()
  if (box === null) throw new Error('no touch area')
  const y = box.y + box.height / 2
  const xs = Array.from({ length: 87 }, (_, i) => {
    const place = Math.abs(((i + 29) % 58) - 29)
    return box.x + 4 + ((box.width - 8) / 29) * place
  })
  const css: Record<string, string> = {
    plain: '',
    noHeader: 'section:has([data-chart-touch]) > h2, section:has([data-chart-touch]) > p { visibility: hidden }',
    noMark: '[data-chart-hairline], [data-chart-hairline] + div { display: none }',
    noChart: '[data-chart-touch] { opacity: 1 } section svg[role=img] { visibility: hidden }',
    noBlur: '* { backdrop-filter: none !important; -webkit-backdrop-filter: none !important }',
    headerLayers: 'section:has([data-chart-touch]) > h2, section:has([data-chart-touch]) > p { will-change: transform }',
    headerContain: 'section:has([data-chart-touch]) > h2, section:has([data-chart-touch]) > p { contain: strict; height: 24px }',
  }
  const style = await page.addStyleTag({ content: ':root {}' })
  for (const drive of ['mouse', 'script'] as const) {
    for (const name of drive === 'mouse' ? ['plain', 'plain'] : ['plain', 'plain', ...Object.keys(css)]) {
      await style.evaluate((element, text) => (element.textContent = text), css[name] ?? '')
      await page.waitForTimeout(150)
      let frames: number[]
      if (drive === 'mouse') {
        await page.evaluate(() => {
          const log: number[] = []
          let last = performance.now()
          const tick = (now: number) => {
            log.push(now - last)
            last = now
            requestAnimationFrame(tick)
          }
          requestAnimationFrame(tick)
          Object.assign(window, { diagLog: log })
        })
        await page.mouse.move(xs[0] ?? 0, y)
        await page.mouse.down()
        for (const x of xs) {
          await page.mouse.move(x, y)
          await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)))
        }
        frames = await page.evaluate(() => (window as unknown as { diagLog: number[] }).diagLog)
        await page.mouse.up()
      } else {
        frames = await page.evaluate(
          ({ xs, y }) =>
            new Promise<number[]>((resolve) => {
              const touch = document.querySelector<HTMLElement>('[data-chart-touch]')
              if (touch === null) throw new Error('no touch')
              touch.setPointerCapture = () => undefined
              const fire = (type: string, x: number, buttons: number) =>
                touch.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: y, pointerId: 7, buttons }))
              fire('pointerdown', xs[0] ?? 0, 1)
              const log: number[] = []
              let last = performance.now()
              let i = 0
              const tick = (now: number) => {
                log.push(now - last)
                last = now
                i += 1
                if (i < xs.length) {
                  fire('pointermove', xs[i] ?? 0, 1)
                  requestAnimationFrame(tick)
                } else {
                  fire('pointerup', 0, 0)
                  resolve(log)
                }
              }
              requestAnimationFrame(tick)
            }),
          { xs, y },
        )
      }
      console.log(`DIAG ${test.info().project.name} ${process.env.VARIANT ?? ''} | ${drive} ${name} | ${stats(frames)}`)
    }
  }
})
