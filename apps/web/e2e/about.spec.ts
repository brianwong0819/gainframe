import { expect, test } from '@playwright/test'

// The intro page (M7-02): on an empty device its main button loads the sample
// and opens Today in one tap; once the sample is there it only opens it.
test.use({ locale: 'zh-CN' })

test('one tap on the intro page loads the sample and opens Today', async ({ page }) => {
  await page.goto('/about')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('积肌 Gainframe')
  await page.getByRole('button', { name: '用示例数据试试' }).click()

  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByTestId('demo-notice')).toBeVisible()
  await expect(page.getByRole('heading', { name: /^上周总结/ })).toBeVisible()

  await page.goto('/about')
  await page.getByRole('link', { name: '打开示例' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
})

test('Settings links to the intro page, and its back link returns', async ({ page }) => {
  await page.goto('/settings')
  await page.getByRole('link', { name: /^关于积肌/ }).click()
  await expect(page).toHaveURL(/\/about$/)
  await page.getByRole('link', { name: '返回' }).click()
  await expect(page).toHaveURL(/\/settings$/)
})
