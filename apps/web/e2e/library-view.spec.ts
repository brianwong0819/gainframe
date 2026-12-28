import { expect, type Page, test } from '@playwright/test'

import { dataLoaded, trackReads } from './loaded.ts'

// Going back to the exercise library from a progress page opened from it finds
// its search and filters as they were left (M7-48).
test.use({ locale: 'zh-CN' })

const byLink = (page: Page) => page.locator('[data-back-link]').click()
const byBrowser = async (page: Page) => {
  await page.goBack()
}

test('the library keeps its search and filters for the way back', async ({ page }) => {
  await trackReads(page)
  await page.goto('/')
  await page.getByRole('button', { name: '看示例数据' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
  await page.goto('/workout')
  await page.locator('main a[href="/workout/exercises"]').click()
  await dataLoaded(page)

  const search = page.getByRole('searchbox')
  const filters = page.getByRole('group', { name: '肌群' })
  const chest = filters.getByRole('button', { name: '胸', exact: true })
  const done = filters.getByRole('button', { name: '练过', exact: true })
  const rows = page.getByRole('list', { name: '动作' }).getByRole('listitem')
  await search.fill('卧推')
  await chest.click()
  await done.click()
  const found = await rows.allInnerTexts()

  for (const [way, back] of [
    ['the back link', byLink],
    ['the browser', byBrowser],
  ] as const)
    await test.step(`by ${way}`, async () => {
      await rows.first().getByRole('button').click()
      await page.getByRole('dialog').locator('a[href^="/progress/exercise"]').click()
      await expect(page).toHaveURL(/\/progress\/exercise/)
      await dataLoaded(page)
      await back(page)
      await expect(page).toHaveURL(/\/workout\/exercises/)
      await expect(search).toHaveValue('卧推')
      await expect(chest).toHaveAttribute('aria-pressed', 'true')
      await expect(done).toHaveAttribute('aria-pressed', 'true')
      await expect.poll(() => rows.allInnerTexts()).toEqual(found)
    })

  await test.step('a new visit starts empty', async () => {
    await byLink(page)
    await page.locator('main a[href="/workout/exercises"]').click()
    await expect(search).toHaveValue('')
    await expect(done).toHaveAttribute('aria-pressed', 'false')
    await expect(chest).toHaveAttribute('aria-pressed', 'false')
  })
})
