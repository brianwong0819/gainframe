import { expect, type Page, test } from '@playwright/test'

import { DAY_MS, put, uuidv7 } from './seed'

// DIAGNOSTIC ONLY, never merged: where the weight chart's slow frames come from.
test.use({ locale: 'zh-CN' })
const STEPS = 40

async function seedWeighIns(page: Page) {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
  const now = Date.now()
  const rows = Array.from({ length: 30 }, (_, index) => {
    const at = new Date(now - (29 - index) * DAY_MS)
    const instant = at.toISOString()
    return {
      id: uuidv7(at.getTime()),
      userId: null,
      createdAt: instant,
      updatedAt: instant,
      deletedAt: null,
      measuredAt: instant,
      localDate: at.toLocaleDateString('en-CA'),
      weightKg: Math.round((62 + index * 0.04 + (index % 3) * 0.2) * 10) / 10,
      bodyFatPct: null,
      skeletalMuscleKg: null,
      fatMassKg: null,
      source: 'manual',
    }
  })
  await put(page, { bodyMetrics: rows })
}

const say = (label: string, text: string) => {
  console.log(`DIAG ${test.info().project.name} | ${label} | ${text}`)
}

// The real drag, with each step's frame time split into script (event to DOM
// change), layout (forced right after) and the rest, and whether it read a new day.
async function drag(page: Page, x0: number, x1: number, y: number, label: string) {
  await page.evaluate(() => {
    const log: { frame: number; js: number; layout: number; changed: number }[] = []
    let last = performance.now()
    let js = 0
    let layout = 0
    let changed = 0
    let moved = 0
    let on = true
    addEventListener('pointermove', () => (moved = performance.now()), { capture: true })
    const observer = new MutationObserver(() => {
      const now = performance.now()
      js += now - moved
      changed += 1
      document.body.getBoundingClientRect()
      layout += performance.now() - now
    })
    observer.observe(document.querySelector('main') ?? document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
    })
    const tick = (now: number) => {
      log.push({ frame: now - last, js, layout, changed })
      last = now
      js = layout = changed = 0
      if (on) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
    Object.assign(window, {
      diagStop: () => {
        on = false
        observer.disconnect()
        return log.map((f) => `${f.frame.toFixed(0)}/${f.js.toFixed(0)}/${f.layout.toFixed(0)}/${f.changed}`).join(' ')
      },
    })
  })
  await page.mouse.move(x0, y)
  await page.mouse.down()
  const heads: string[] = []
  for (let step = 1; step <= STEPS; step += 1) {
    await page.mouse.move(x0 + ((x1 - x0) * step) / STEPS, y)
    heads.push(
      await page.evaluate(
        () =>
          new Promise<string>((resolve) =>
            requestAnimationFrame(() => resolve(document.querySelector('main section h2')?.textContent ?? '')),
          ),
      ),
    )
  }
  await page.mouse.up()
  say(label, String(await page.evaluate('diagStop()')))
  say(`${label} readings`, `${String(new Set(heads).size)} distinct: ${heads.join(',')}`)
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
  const right = box.x + box.width - 2
  const left = box.x + 2
  const y = box.y + box.height / 2
  await drag(page, right, left, y, 'drag-1')
  await drag(page, right, left, y, 'drag-2')

  // Cost of each script part alone, no drawing.
  say(
    'script',
    await page.evaluate(() => {
      const time = (name: string, run: (i: number) => unknown) => {
        const costs = Array.from({ length: 30 }, (_, i) => {
          const start = performance.now()
          for (let n = 0; n < 5; n += 1) run(i)
          return (performance.now() - start) / 5
        })
        return `${name} first=${(costs[0] ?? 0).toFixed(1)} mean=${(costs.reduce((a, b) => a + b, 0) / 30).toFixed(2)} max=${Math.max(...costs).toFixed(1)}`
      }
      const day = (i: number) => new Date(Date.UTC(2026, 10, 1 + i))
      const options = { month: 'short', day: 'numeric', weekday: 'short', timeZone: 'UTC' } as const
      const kept = new Intl.DateTimeFormat('zh', options)
      return [
        time('newDateFormat', (i) => new Intl.DateTimeFormat('zh', options).format(day(i))),
        time('newDateFormatEn', (i) => new Intl.DateTimeFormat('en', options).format(day(i))),
        time('keptDateFormat', (i) => kept.format(day(i))),
        time('newNumberFormat', (i) => new Intl.NumberFormat('zh', { minimumFractionDigits: 1 }).format(i)),
      ].join(' ; ')
    }),
  )

  // Changes per frame, made straight on the DOM without React. Parts: h heading,
  // v value, s sub line, l hairline in the chart's svg, t hairline as a div
  // moved by transform, L header on its own layer, c repaint the whole card,
  // o opposite corner (a dot at the bottom right of the chart).
  const scenarios = ['-', 'l', 't', 'hvs', 'hl', 'sl', 'hvsl', 'hvst', 'hvsLt', 'hvsLl', 'c', 'hl', 'hvsl', 'hvst']
  for (const scenario of scenarios) {
    const frames = await page.evaluate(
      (name) =>
        new Promise<string>((resolve) => {
          const has = (part: string) => name.includes(part)
          const touch = document.querySelector<HTMLElement>('[data-chart-touch]')
          const section = touch?.closest('section')
          const heading = section?.querySelector('h2')
          const svg = section?.querySelector('svg[role=img]')
          if (!touch || !section || !heading || !svg) throw new Error('no card')
          const value = section.querySelector('.text-title')
          const sub = section.children[2]
          if (!value || !sub) throw new Error('no header')
          const parts = [heading, value, sub]
          const before = parts.map((element) => element.innerHTML)
          const line = document.createElementNS('http://www.w3.org/2000/svg', 'line')
          line.setAttribute('y1', '8')
          line.setAttribute('y2', '182')
          line.setAttribute('class', 'stroke-ink-2')
          if (has('l')) svg.append(line)
          const bar = document.createElement('div')
          bar.style.cssText = 'position:absolute;left:0;top:8px;width:1px;height:174px;background:gray;will-change:transform'
          if (has('t')) touch.append(bar)
          if (has('L')) parts.forEach((part) => part.setAttribute('style', 'will-change:transform'))
          const options = { month: 'short', day: 'numeric', weekday: 'short', timeZone: 'UTC' } as const
          const days = Array.from({ length: 80 }, (_, i) =>
            new Intl.DateTimeFormat('zh', options).format(new Date(Date.UTC(2026, 10, 1 + (i % 30)))),
          )
          const frames: number[] = []
          let last = 0
          const tick = (now: number) => {
            if (last > 0) frames.push(now - last)
            last = now
            const i = frames.length
            if (i >= 60) {
              line.remove()
              bar.remove()
              section.style.backgroundColor = ''
              parts.forEach((part, index) => {
                part.removeAttribute('style')
                part.innerHTML = before[index] ?? ''
              })
              // The first ten frames settle the layers of the scenario.
              const kept = frames.slice(10).sort((x, y) => x - y)
              const at = (q: number) => (kept[Math.floor(kept.length * q)] ?? 0).toFixed(0)
              setTimeout(() => {
                resolve(`p50=${at(0.5)} p80=${at(0.8)} p95=${at(0.95)} first=${frames.slice(0, 6).map((f) => f.toFixed(0)).join(' ')}`)
              }, 200)
              return
            }
            if (has('h')) heading.textContent = `${days[i] ?? ''} · 7 日平均`
            if (has('v')) value.textContent = (62 + i / 10).toFixed(1)
            if (has('s')) sub.textContent = `当天称重 ${(62 + i / 10).toFixed(1)} kg`
            if (has('l')) {
              line.setAttribute('x1', String((i % 40) * 7))
              line.setAttribute('x2', String((i % 40) * 7))
            }
            if (has('t')) bar.style.transform = `translateX(${String((i % 40) * 7)}px)`
            if (has('c')) section.style.backgroundColor = `rgb(${String(200 + (i % 2))} 200 200)`
            requestAnimationFrame(tick)
          }
          requestAnimationFrame(tick)
        }),
      scenario,
    )
    say(`dom ${scenario}`, frames)
  }
})
