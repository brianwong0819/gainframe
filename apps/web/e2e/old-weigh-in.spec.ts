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
  await expect(sheet).toBeHidden()
  await expect(todayCard(page).getByRole('button', { name: '修改' })).toBeVisible()
}

test('an old last weigh-in is named with its day, and the verdict returns with new ones', async ({
  page,
}) => {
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
