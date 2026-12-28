import { expect, test } from '@playwright/test'

import { keepSets } from './complete-set'

// Every back link returns to the page the person came from, not to the page
// above it in the app's layout; with no earlier page it goes to the parent.
test.use({ locale: 'zh-CN' })

test("back from an exercise's strength page returns to the workout in progress", async ({
  page,
}) => {
  await page.goto('/workout')
  await page.getByRole('button', { name: '开始训练' }).click()
  await page.getByRole('button', { name: '添加动作' }).click()
  await page.getByRole('searchbox').fill('杠铃卧推')
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^杠铃卧推/ })
    .click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await keepSets(page, 1)
  const weight = page.getByRole('textbox', { name: '第 1 组重量' })
  await weight.fill('40')
  await weight.press('Enter')
  await page.getByRole('main').getByRole('button', { name: '完成第 1 组' }).last().click()
  await expect(page.getByRole('button', { name: '取消完成第 1 组' })).toBeVisible()

  await page.getByRole('button', { name: '杠铃卧推 的动作详情' }).click()
  await page.getByRole('dialog').getByRole('link', { name: '看力量变化' }).click()
  await expect(page).toHaveURL(/\/progress\/exercise\/?#/)

  const back = page.locator('[data-back-link]')
  await expect(back).toHaveText('返回')
  await back.click()
  await expect(page).toHaveURL(/\/workout\/session\/?$/)
  await expect(page.getByRole('button', { name: '取消完成第 1 组' })).toBeVisible()
})

test('back after going forth and back leaves the app only from its first page', async ({
  page,
}) => {
  await page.goto('/settings')
  // The page the app opened on has no earlier page: the link names its parent.
  await expect(page.locator('[data-back-link]')).toHaveText('今天')

  await page.getByRole('link', { name: /诊断/ }).click()
  await expect(page).toHaveURL(/\/settings\/diagnostics\/?$/)
  await page.locator('[data-back-link]').click()
  await expect(page).toHaveURL(/\/settings\/?$/)
  await expect(page.locator('.held-page')).toBeEmpty()
  // Back at the first page: the history still holds the page the app left, but
  // not one of the app's own, so the link goes to its parent.
  await expect(page.locator('[data-back-link]')).toHaveText('今天')
})

test('a page opened directly goes back to its parent', async ({ page }) => {
  await page.goto('/progress/weight')
  await page.locator('[data-back-link]').click()
  await expect(page).toHaveURL(/\/progress\/?$/)
})

test('the title sits at the same distance under the back link on each page', async ({ page }) => {
  for (const path of ['/settings', '/food/add', '/food/describe', '/food/photo', '/coach']) {
    await page.goto(path)
    const link = await page.locator('[data-back-link]').boundingBox()
    const title = await page.getByRole('heading', { level: 1 }).boundingBox()
    if (link === null || title === null) throw new Error(`${path}: no back link or title`)
    expect(Math.round(title.y - link.y - link.height), path).toBe(8)
  }
})
