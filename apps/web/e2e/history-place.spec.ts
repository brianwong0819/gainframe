import { expect, type Locator, type Page, test } from '@playwright/test'

import { openTwoYears } from './two-years'

// Going back from a past workout finds History where it was left (M1-20),
// with two years of log, of which the list draws only a part at first.
test.use({ locale: 'zh-CN' })

const topOf = (card: Locator) => card.evaluate((element) => element.getBoundingClientRect().top)

// Opens the workout at `index` from a third of the way down the screen, goes
// back, and expects its card at the same height.
async function openAndReturn(page: Page, index: number, back: () => Promise<unknown>) {
  const card = page.getByRole('main').getByRole('listitem').nth(index)
  await card.evaluate((element) => {
    window.scrollBy(0, element.getBoundingClientRect().top - window.innerHeight / 3)
  })
  const top = await topOf(card)
  const href = await card.getByRole('link').getAttribute('href')
  await card.getByRole('link').click()
  await expect(page).toHaveURL(/\/workout\/past\/?#/)
  await expect(page.getByRole('button', { name: '删除这次训练' })).toBeVisible()

  await back()
  await expect(page).toHaveURL(/\/workout\/history\/?$/)
  await expect(card.getByRole('link')).toHaveAttribute('href', href ?? '')
  await expect(card).toBeInViewport()
  expect(Math.abs((await topOf(card)) - top)).toBeLessThanOrEqual(1)
}

test('going back from a past workout returns to its card', async ({ page }) => {
  test.setTimeout(90_000)
  const workouts = await openTwoYears(page)
  await page.goto('/workout')
  const history = page.getByRole('link', { name: /训练历史/ })
  await history.click()
  const cards = page.getByRole('main').getByRole('listitem')
  await expect(cards).toHaveCount(workouts, { timeout: 20_000 })

  const byLink = () => page.locator('[data-back-link]').click()
  const byBrowser = () => page.goBack()
  await test.step('far down, by the back link', () => openAndReturn(page, 200, byLink))
  await test.step('far down, by the browser', () => openAndReturn(page, 120, byBrowser))
  await test.step('among the first cards drawn', () => openAndReturn(page, 15, byLink))
  await expect(cards).toHaveCount(workouts)

  await test.step('a new visit starts at the top', async () => {
    await byLink()
    await history.click()
    await expect(cards).toHaveCount(workouts, { timeout: 20_000 })
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
  })
})
