import { expect, test } from '@playwright/test'

import { DAY_MS } from './seed'
import { seedTwoDayPlan, train } from './two-day-plan'

// ROADMAP M1-31: once today's workout is done, Today names it and no page asks
// for the next one in the accent colour. A workout cut short is in
// `cut-short.spec.ts`.
test.use({ locale: 'zh-CN' })

test('Today names the finished workout until the next morning', async ({ page }) => {
  await seedTwoDayPlan(page)
  await train(page, 3)
  await page.getByRole('link', { name: '今天', exact: true }).click()
  const done = page.getByRole('link', { name: /^推 练完了 · 3 组\s*下一练：拉$/ })
  await expect(done).toBeVisible()
  await expect(page.getByRole('heading', { name: '今天练了推' })).toBeVisible()
  await expect(page.getByRole('button', { name: /^开始/ })).toHaveCount(0)
  await done.click()
  await expect(page.getByRole('heading', { name: '推', level: 1 })).toBeVisible()
  await page.getByRole('link', { name: '返回' }).click()
  await expect(done).toBeVisible()

  // The app stays open overnight and comes back to the foreground.
  await page.clock.setFixedTime(new Date(new Date().setHours(8, 0, 0, 0) + DAY_MS))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(page.getByRole('button', { name: '开始「拉」' })).toBeVisible()
  await expect(done).toHaveCount(0)
  await expect(page.getByRole('heading', { name: '今天练了推' })).toHaveCount(0)
})

test('a further workout starts in two taps, from a quiet button', async ({ page }) => {
  await seedTwoDayPlan(page)
  const start = page.getByRole('button', { name: /^开始「/ })
  const background = () => start.evaluate((button) => getComputedStyle(button).backgroundColor)
  const accent = await background()
  await train(page, 3)
  await page.getByRole('link', { name: '今天', exact: true }).click()
  await expect(page.getByRole('link', { name: /^推 练完了/ })).toBeVisible()

  await page.getByRole('link', { name: '训练', exact: true }).click()
  await expect(start).toHaveText('开始「拉」')
  expect(await background()).not.toBe(accent)
  await start.click()
  await expect(page).toHaveURL(/\/workout\/session\/?$/)
})
