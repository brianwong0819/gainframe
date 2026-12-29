import { expect, type Page, test } from '@playwright/test'

import { dragAlongChart } from './chart-drag'
import { DAY_MS, put, uuidv7 } from './seed'
import { openTwoYears } from './two-years'

// ROADMAP M4-04: reading along the weight chart, timed by `dragAlongChart`.
test.use({ locale: 'zh-CN' })

const WEIGH_INS = 30

// Thirty mornings ending `daysAgo` days ago, rising about 0.04 kg a day, written straight
// into IndexedDB once the app has created it.
async function seedWeighIns(page: Page, daysAgo = 0) {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
  const last = Date.now() - daysAgo * DAY_MS
  const rows = Array.from({ length: WEIGH_INS }, (_, index) => {
    const at = new Date(last - (WEIGH_INS - 1 - index) * DAY_MS)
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

// The range once ran from the first weigh-in, so two years of log near 64 kg
// were drawn on a scale up to 96 kg, and "Since day one" coloured the latest
// point by the average rate since then: too slow beside an "on target" page (M4-22).
test('two years of weigh-ins fill the chart, and both pages judge today alike', async ({
  page,
}) => {
  await openTwoYears(page)
  await page.goto('/progress/weight')
  await expect(page.getByText('在目标范围')).toBeVisible()
  await page.getByRole('button', { name: '全部', exact: true }).click()
  const chart = page.getByRole('img', { name: /体重趋势/ })
  const latest = chart.locator('circle').last()
  await expect(page.getByText('65.0', { exact: true })).toBeVisible()
  // Each chart is drawn again after it first shows, and a dot already off the
  // page has an empty fill, so both reads are retried.
  let onWeightPage = ''
  await expect(async () => {
    onWeightPage = await latest.evaluate((dot) => getComputedStyle(dot).fill)
    expect(onWeightPage).not.toBe('')
  }).toPass()

  await page.goto('/progress/journey')
  await expect(page.getByText('65.0', { exact: true })).toBeVisible()
  await expect(latest).toHaveCSS('fill', onWeightPage)
})

test('the Progress card still draws the average after months without a weigh-in', async ({
  page,
}) => {
  await seedWeighIns(page, 100)
  await page.goto('/progress')
  const dot = page.getByRole('img', { name: /近 12 周体重/ }).locator('circle')
  await expect(dot).toHaveAttribute('cy', /^[\d.]+$/)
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
