import { expect, type Page, test } from '@playwright/test'

import { DAY_MS, earlierToday } from './seed.ts'

// A workout nobody logged is added from History afterwards (ROADMAP M1-34). The
// test runs in Chinese, the language the export renders.
test.use({ locale: 'zh-CN' })

const open = async (page: Page) => {
  await page.getByRole('button', { name: '补记一次训练' }).click()
  return page.getByRole('dialog', { name: '补记一次训练' })
}

test('yesterday’s plan day is logged as last time, without a time or a length', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: '看示例数据' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
  await page.goto('/workout')
  await page.getByRole('link', { name: /训练历史/ }).click()
  await expect(page).toHaveURL(/\/workout\/history\/?$/)
  const sheet = await open(page)
  await expect(sheet.getByRole('button', { name: '后一天' })).toBeEnabled()
  await expect(sheet.getByRole('button', { pressed: true })).toHaveText(/^全身 [AB]$/)

  // No day to come; back to yesterday.
  await sheet.getByRole('button', { name: '后一天' }).click()
  await expect(sheet.getByRole('button', { name: '后一天' })).toBeDisabled()
  await sheet.getByRole('button', { name: '前一天' }).click()
  await expect(sheet.getByRole('button', { name: '后一天' })).toBeEnabled()

  const log = sheet.getByRole('button', { name: /^记入这 \d+ 组$/ })
  const count = /\d+/.exec((await log.textContent()) ?? '')?.[0] ?? ''
  await log.click()
  await expect(page).toHaveURL(/\/workout\/past\/?#/)
  await expect(page.getByText(/ · 补记$/)).toBeVisible()
  await expect(page.getByText('时长')).toBeHidden()
  await expect(page.getByRole('button', { name: /^编辑第 \d+ 组/ })).toHaveCount(Number(count))

  await page.locator('[data-back-link]').click()
  await expect(
    page.getByRole('main').getByRole('listitem').filter({ hasText: '补记 · ' }),
  ).toHaveCount(1)
})

test('without a plan or a log, a day is saved and its exercises added', async ({ page }) => {
  await page.goto('/workout/history')
  const sheet = await open(page)
  await sheet.getByRole('button', { name: '前一天' }).click()
  const day = new Date(earlierToday() - 2 * DAY_MS)
  await expect(sheet).toContainText(`${String(day.getMonth() + 1)}月${String(day.getDate())}日`)
  await sheet.getByRole('button', { name: '下一步：填动作' }).click()
  await expect(page).toHaveURL(/\/workout\/past\/?#/)
  await page.getByRole('button', { name: '添加动作' }).click()
  await page.getByRole('searchbox').fill('杠铃卧推')
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^杠铃卧推/ })
    .click()
  await page
    .getByRole('dialog', { name: '第 1 组 · 杠铃卧推' })
    .getByRole('button', { name: /^记入 · / })
    .click()
  await expect(page.getByRole('button', { name: /^编辑第 1 组/ })).toBeVisible()
  await page.locator('[data-back-link]').click()
  // The page being left lists the sets, so wait for History before reading its card.
  await expect(page).toHaveURL(/\/workout\/history\/?$/)
  await expect(page.getByRole('main').getByRole('listitem')).toContainText('补记 · 1 组')
})
