import { expect, type Page, test } from '@playwright/test'

import { eachFrame, places } from './frames.ts'

// What opens, arrives or leaves in place moves what stands below it over
// several frames, not in one ("Motion" in docs/design-system.md, M7-70).
test.use({ reducedMotion: 'no-preference', locale: 'zh-CN' })

async function loadSample(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: '看示例数据' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
}

// The start and the end alone would be a jump.
const JUMP = 2

const facts = (page: Page) => page.getByRole('main').getByRole('listitem').getByRole('button')

test('a row that opens and closes moves the rows below it smoothly', async ({ page }) => {
  await loadSample(page)
  await page.goto('/progress/known')
  const first = facts(page).first()
  await expect(first).toBeVisible()
  const below = { selector: 'main li', text: '涨的多半是肌肉' }
  for (const expanded of ['true', 'false']) {
    const frames = await eachFrame(page, below, () => first.click())
    await expect(first).toHaveAttribute('aria-expanded', expanded)
    expect(places(frames, 'top').length).toBeGreaterThan(JUMP)
  }
})

test('a meal logged in one tap makes room for itself, and gives it back', async ({ page }) => {
  await loadSample(page)
  await page.goto('/food')
  const quick = page.getByRole('button', { name: /^记一份/ })
  // How many meals the sample has for today depends on the hour.
  const meals = page.getByRole('main').locator('ol > li')
  await expect(quick.first()).toBeVisible()
  const before = await meals.count()
  await quick.first().click()
  await expect(meals).toHaveCount(before + 1)
  // New meals come first, so the last one is pushed down.
  const below = { selector: 'main ol > li:last-child' }
  const added = await eachFrame(page, below, () => quick.nth(1).click())
  await expect(meals).toHaveCount(before + 2)
  expect(places(added, 'top').length).toBeGreaterThan(JUMP)
  const undone = await eachFrame(page, below, () =>
    page.getByRole('button', { name: '撤销' }).last().click(),
  )
  await expect(meals).toHaveCount(before + 1)
  expect(places(undone, 'top').length).toBeGreaterThan(JUMP)
})

test.describe('with Reduce Motion', () => {
  test.use({ reducedMotion: 'reduce' })

  test('a row opens at once', async ({ page }) => {
    await loadSample(page)
    await page.goto('/progress/known')
    const first = facts(page).first()
    await expect(first).toBeVisible()
    const frames = await eachFrame(page, { selector: 'main li', text: '涨的多半是肌肉' }, () =>
      first.click(),
    )
    await expect(first).toHaveAttribute('aria-expanded', 'true')
    expect(places(frames, 'top')).toHaveLength(JUMP)
  })
})
