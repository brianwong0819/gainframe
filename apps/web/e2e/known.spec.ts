import { expect, test } from '@playwright/test'

// M9-01 "What it knows about you": the row at the end of "Since day one"
// opens the page; with the sample data the meter counts the known facts, a
// tap on one shows what it is based on, and before any record every fact is
// still being learned with what it needs.
test.use({ locale: 'zh-CN' })

test('the sample opens from Since day one with its facts and their basis', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '看示例数据' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
  await page.goto('/progress/journey')
  await page.getByRole('link', { name: /^它对你的了解/ }).click()
  await expect(page).toHaveURL(/\/progress\/known$/)

  await expect(page.getByRole('heading', { name: '它对你的了解', level: 1 })).toBeVisible()
  await expect(page.getByRole('meter', { name: '已经了解' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '训练' })).toBeVisible()
  const start = page.getByRole('button', { name: /开练/ })
  await start.click()
  await expect(start).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByText(/^根据 \d+ 次训练/)).toBeVisible()
})

test('before any record every fact says what it still needs', async ({ page }) => {
  await page.goto('/progress/known')
  await expect(page.getByRole('heading', { name: '还在学' })).toBeVisible()
  await expect(page.getByText('0 / 7', { exact: true })).toBeVisible()
  await expect(page.getByText('再练 6 次', { exact: true })).toBeVisible()
  await expect(page.getByText('再记 14 天饮食', { exact: true })).toBeVisible()
})
