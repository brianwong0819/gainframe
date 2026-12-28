import { expect, test } from '@playwright/test'

import { pages } from './pages.ts'

// ROADMAP M4-05: on a laptop screen no page stretches across the width. The
// tab bar stands at the left edge clear of the page, one-column pages keep a
// readable width in the middle, and Today, Progress and Food set their cards
// in two columns ("Wide layout" in docs/design/device.md).
test.use({ viewport: { width: 1440, height: 900 }, locale: 'zh-CN' })

// --measure and --measure-wide in src/styles/tokens.css.
const MEASURE = 640
const MEASURE_WIDE = 1040

const widePages = new Set(['/', '/food', '/progress', '/about'])

const twoColumnPages = new Set(['/', '/food'])

for (const { name, path } of pages) {
  test(`${name} keeps a centred width at 1440 px`, async ({ page }) => {
    await page.goto(path)
    const main = page.locator('main')
    await expect(main).toBeVisible()

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow, 'horizontal scroll').toBe(0)

    const box = await main.boundingBox()
    if (!box) throw new Error('main has no box')
    if (widePages.has(path)) expect(box.width).toBe(MEASURE_WIDE)
    else expect(box.width).toBeLessThanOrEqual(MEASURE)
    expect(Math.abs(box.x - (1440 - box.x - box.width))).toBeLessThanOrEqual(1)

    const tabBar = page.getByRole('navigation', { name: '主导航' })
    if ((await tabBar.count()) > 0) {
      const rail = await tabBar.boundingBox()
      if (!rail) throw new Error('the tab bar has no box')
      expect(rail.x + rail.width, 'the tab bar clears the page').toBeLessThan(box.x)
    }

    if (twoColumnPages.has(path)) {
      const columns = page.locator('.wide-column')
      await expect(columns).toHaveCount(2)
      // Both boxes from one frame: a card that appears above the columns
      // between two separate reads (Today's sample offer) moves only one.
      const [start, end] = await columns.evaluateAll((elements) =>
        elements.map((element) => {
          const { x, y, width } = element.getBoundingClientRect()
          return { x, y, width }
        }),
      )
      if (!start || !end) throw new Error('a column has no box')
      expect(end.x, 'the columns stand side by side').toBeGreaterThan(start.x + start.width)
      expect(end.y).toBe(start.y)
    }
  })
}

test('Progress keeps Food under Body, beside Training', async ({ page }) => {
  await page.goto('/progress')
  const part = (name: string) => page.getByRole('heading', { name, exact: true })
  await expect(part('饮食')).toBeVisible()
  const [body, training, food] = await page
    .locator('.progress-columns > *')
    .evaluateAll((elements) =>
      elements.map((element) => {
        const { x, y, width, bottom } = element.getBoundingClientRect()
        return { x, y, width, bottom }
      }),
    )
  if (!body || !training || !food) throw new Error('a part has no box')
  expect(training.x, 'Training stands in the right column').toBeGreaterThan(body.x + body.width)
  expect(training.y).toBe(body.y)
  expect(food.x).toBe(body.x)
  expect(food.y - body.bottom, 'Food follows Body at one gap').toBeLessThanOrEqual(20)
})

test('the tab bar stands upright and its selected capsule follows the tab', async ({ page }) => {
  await page.goto('/')
  const tabBar = page.getByRole('navigation', { name: '主导航' })
  const tabs = tabBar.getByRole('link')
  await expect(tabs).toHaveCount(3)
  const boxes = await Promise.all([0, 1, 2].map((index) => tabs.nth(index).boundingBox()))
  const [today, workout, food] = boxes
  if (!today || !workout || !food) throw new Error('a tab has no box')
  expect(workout.x).toBe(today.x)
  expect(food.x).toBe(today.x)
  expect(workout.y).toBeGreaterThan(today.y + today.height - 1)
  expect(food.y).toBeGreaterThan(workout.y + workout.height - 1)

  await tabs.nth(2).click()
  await expect(page).toHaveURL(/\/food\/?$/)
  const knob = await tabBar.locator('.tab-knob').boundingBox()
  if (!knob) throw new Error('the selected capsule has no box')
  expect(Math.abs(knob.y - food.y)).toBeLessThanOrEqual(1)
})
