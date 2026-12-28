import { expect, type Page, test } from '@playwright/test'

import { DAY_MS } from './seed'

// ROADMAP M4-25: 24 days after the last weigh-in the app still said "on target".
test.use({ locale: 'zh-CN' })

const VERDICT = /在目标范围|偏慢|偏快/
const OVERDUE = /上次称重是 \d+月\d+日，称一次就更新。/

const todayCard = (page: Page) =>
  page.locator('section').filter({ has: page.getByRole('button', { name: /^(记体重|修改)$/ }) })

// Moves the date of every page opened from now on, on top of earlier moves, and
// leaves the clock animations run on alone, which `page.clock` does not (L-148).
async function daysPass(page: Page, days: number) {
  await page.addInitScript((ms) => {
    window.Date = new Proxy(Date, {
      construct: (target, args) =>
        Reflect.construct(target, args.length === 0 ? [target.now() + ms] : args) as Date,
      get: (target, key): unknown =>
        key === 'now' ? () => target.now() + ms : Reflect.get(target, key),
    })
  }, days * DAY_MS)
}

// Today's card, the Progress card and the weight page's main card, in turn.
async function onEachCard(page: Page, check: (text: () => Promise<string>) => Promise<void>) {
  await page.goto('/')
  await check(() => todayCard(page).innerText())
  await page.goto('/progress')
  await check(() => page.locator('a[href^="/progress/weight"]').first().innerText())
  await page.goto('/progress/weight')
  const main = page.locator('section').filter({ has: page.getByRole('img', { name: /体重趋势/ }) })
  await check(() => main.innerText())
}

async function weighIn(page: Page) {
  await page.goto('/')
  await todayCard(page).getByRole('button', { name: '记体重' }).click()
  const sheet = page.getByRole('dialog', { name: '记体重' })
  await sheet.getByRole('button', { name: /^记下/ }).click()
  try {
    await expect(sheet).toBeHidden()
  } catch (error) {
    console.log(
      'STUCK',
      await page.evaluate(() => {
        const w = window as unknown as { diag: string[]; frames: number }
        return JSON.stringify({
          log: w.diag,
          frames: w.frames,
          now: Date.now(),
          perf: performance.now(),
        })
      }),
      await sheet.innerText(),
    )
    throw error
  }
  await expect(todayCard(page).getByRole('button', { name: '修改' })).toBeVisible()
}

test('an old last weigh-in is named with its day, and the verdict returns with new ones', async ({
  page,
}) => {
  page.on('pageerror', (error) => {
    console.log('PAGEERROR', error.message, error.stack)
  })
  page.on('console', (message) => {
    if (message.type() === 'error') console.log('CONSOLE', message.text())
  })
  await page.addInitScript(() => {
    const w = window as unknown as { diag: string[]; frames: number }
    w.diag = []
    w.frames = 0
    const t = () => Math.round(document.timeline.currentTime as number)
    for (const name of ['pointerdown', 'pointerup', 'pointercancel', 'click', 'blur', 'focus']) {
      addEventListener(
        name,
        (event) => {
          const el = event.target as HTMLElement
          const p = event as PointerEvent
          w.diag.push(
            [t(), name, el.tagName, (el.innerText ?? '').slice(0, 14), p.clientX, p.clientY].join(
              ' ',
            ),
          )
        },
        true,
      )
    }
    addEventListener('unhandledrejection', (event) => w.diag.push(`reject ${String(event.reason)}`))
    let last = ''
    const frame = () => {
      w.frames += 1
      const button = [...document.querySelectorAll('dialog button')].find((b) =>
        (b as HTMLElement).innerText.includes('记下'),
      ) as HTMLButtonElement | undefined
      if (button) {
        const dialog = button.closest('dialog')
        const panel = dialog?.querySelector('.sheet-panel')
        const r = button.getBoundingClientRect()
        const now = [
          dialog?.open,
          button.innerText,
          Math.round(r.y),
          button.disabled,
          button.getAttribute('aria-busy'),
          panel ? getComputedStyle(panel).opacity.slice(0, 4) : '',
        ].join()
        if (now !== last) w.diag.push(`${String(t())} ${now}`)
        last = now
      }
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  })
  await page.goto('/')
  await page.getByRole('button', { name: '看示例数据' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
  await onEachCard(page, async (text) => {
    await expect.poll(text).toMatch(VERDICT)
  })

  // 24 days later, without a weigh-in in between.
  await daysPass(page, 24)
  await onEachCard(page, async (text) => {
    await expect.poll(text).toMatch(OVERDUE)
    expect(await text()).not.toMatch(VERDICT)
  })
  // The food check gives no cause for a rate that is no longer known.
  await expect(page.getByRole('main')).not.toContainText(VERDICT)

  // The first weigh-in back is one reading, not an average.
  await weighIn(page)
  await onEachCard(page, async (text) => {
    await expect.poll(text).toContain('连续两周都称过，就能看到每周变化。')
    expect(await text()).not.toMatch(VERDICT)
    expect((await text()).split('\n')[0]).not.toContain('7 日平均')
  })

  await daysPass(page, 7)
  await weighIn(page)
  await onEachCard(page, async (text) => {
    await expect.poll(text).toMatch(VERDICT)
  })
})
