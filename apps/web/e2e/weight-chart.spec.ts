import { expect, type Page, test } from '@playwright/test'

import { dragAlongChart } from './chart-drag'
import { DAY_MS, put, uuidv7 } from './seed'

// ROADMAP M4-04: reading along the weight chart, timed by `dragAlongChart`.
test.use({ locale: 'zh-CN' })

const WEIGH_INS = 30

// Thirty mornings ending today, rising about 0.04 kg a day, written straight
// into IndexedDB once the app has created it.
async function seedWeighIns(page: Page) {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
  const now = Date.now()
  const rows = Array.from({ length: WEIGH_INS }, (_, index) => {
    const at = new Date(now - (WEIGH_INS - 1 - index) * DAY_MS)
    const localDate = at.toLocaleDateString('en-CA')
    const instant = at.toISOString()
    return {
      id: uuidv7(at.getTime()),
      userId: null,
      createdAt: instant,
      updatedAt: instant,
      deletedAt: null,
      measuredAt: instant,
      localDate,
      weightKg: Math.round((62 + index * 0.04 + (index % 3) * 0.2) * 10) / 10,
      bodyFatPct: null,
      skeletalMuscleKg: null,
      fatMassKg: null,
      source: 'manual',
    }
  })
  await put(page, { bodyMetrics: rows })
  // Dexie keeps the weigh-ins Today has just read and does not see this write.
  await page.reload()
}

test('dragging along the weight chart reads each day without a long frame @timing', async ({
  page,
}) => {
  await seedWeighIns(page)
  await page.getByRole('link', { name: /^进度/ }).click()
  await page.getByRole('link', { name: /体重 · 7 日平均/ }).click()
  await expect(page).toHaveURL(/\/progress\/weight$/)
  const card = page.locator('section').filter({ has: page.getByRole('img', { name: /体重趋势/ }) })
  const heading = card.getByRole('heading')
  await expect(heading).toHaveText('今天 · 7 日平均')

  await dragAlongChart(page, WEIGH_INS)
  // The hairline is on the first day of the range.
  await expect(heading).not.toHaveText('今天 · 7 日平均')
  await expect(card).toContainText('当天称重')
  await page.mouse.up()
  await expect(heading).toHaveText('今天 · 7 日平均')
})

// Before seven weigh-ins the Progress page shows the first-days card: the
// latest weigh-in, how many more days the average needs, and the button.
test('the Progress page counts down to the 7-day average', async ({ page }) => {
  await page.goto('/progress')
  const card = page.locator('section').filter({ has: page.getByRole('heading', { name: '体重' }) })
  await card.getByRole('button', { name: '记今天体重' }).click()
  await page.getByRole('dialog', { name: '记体重' }).getByRole('button', { name: /^记下/ }).click()
  await expect(page.getByRole('heading', { name: '体重 · 最近一次' })).toBeVisible()
  await expect(page.getByText('已记 1 天')).toBeVisible()
  await expect(page.getByText('再记 6 天，就能算出 7 日平均和每周涨了多少。')).toBeVisible()
})
