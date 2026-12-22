import { expect, type Page, test } from '@playwright/test'

import { putPlan } from './seed'

// ROADMAP M9-09: one tap puts warm-up sets before a loaded exercise's first
// set, worked out from its weight, and the same button takes them out again.
test.use({ locale: 'zh-CN' })

const BENCH = '00000000-0000-7000-8000-000000000001'
const ROW = '00000000-0000-7000-8000-000000000017'

const row = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
  await putPlan(page, '推', [BENCH, ROW], 3)
  // Dexie does not see rows written straight into IndexedDB until the page loads again.
  await page.goto('/workout')
  await page.getByRole('button', { name: '开始「推」' }).click()
  const weight = page.getByRole('textbox', { name: '第 1 组重量' })
  await expect(weight).toBeVisible()
  // Without a weight there is nothing to work them out from.
  await expect(page.getByRole('button', { name: /组热身$/ })).toHaveCount(0)
  await weight.fill('100')
  await weight.press('Enter')
  await expect(weight).toHaveValue('100')
})

test('one tap adds the warm-ups, and the same button takes them out', async ({ page }) => {
  await page.getByRole('button', { name: '加 3 组热身' }).click()
  await expect(row(page, '热身 1')).toContainText('40')
  await expect(row(page, '热身 2')).toContainText('60')
  await expect(row(page, '热身 3')).toContainText('80')
  // The working sets keep their numbers, and the panel starts with the warm-up.
  await expect(row(page, '组 1').first()).toContainText('100')
  await expect(page.locator('.set-panel')).toContainText('杠铃卧推 · 热身 1/3')

  await page.getByRole('button', { name: '去掉热身' }).click()
  await expect(row(page, '热身 1')).toHaveCount(0)
  await expect(page.locator('.set-panel')).toContainText('杠铃卧推 · 组 1/3')
  await expect(page.getByRole('button', { name: '加 3 组热身' })).toBeVisible()
})

test('a done warm-up rests briefly and stays when the others are removed', async ({ page }) => {
  await page.getByRole('button', { name: '加 3 组热身' }).click()
  const panel = page.locator('.set-panel')
  await expect(panel).toContainText('热身 1/3')
  await panel.getByRole('button', { name: '完成热身第 1 组' }).click()
  const rest = page.getByRole('dialog', { name: '组间休息' })
  await expect(rest).toBeVisible()
  // The bench press rests three minutes; a warm-up at most one.
  await expect(rest.getByRole('timer')).toHaveText(/^(1:00|0:\d\d)$/)
  await expect(rest).toContainText('杠铃卧推 · 热身 2/3')
  await rest.getByRole('button', { name: '关闭' }).click()
  await expect(rest).toBeHidden()

  await page.getByRole('button', { name: '去掉热身' }).click()
  await expect(row(page, '热身 2')).toHaveCount(0)
  await expect(page.getByRole('button', { name: '取消完成热身第 1 组' })).toBeVisible()
  await expect(panel).toContainText('组 1/3')
  await expect(page.getByRole('button', { name: /组热身$/ })).toHaveCount(0)
})

test('the panel stays with the exercise chosen out of order', async ({ page }) => {
  const panel = page.locator('.set-panel')
  const cable = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: '坐姿绳索划船', exact: true }) })
  await cable.getByRole('button', { name: '组 1', exact: true }).click()
  await expect(panel).toContainText('坐姿绳索划船 · 组 1/3')
  const weight = page.getByRole('textbox', { name: '第 1 组重量' })
  await weight.fill('50')
  await weight.press('Enter')
  await expect(weight).toHaveValue('50')
  await cable.getByRole('button', { name: '加 2 组热身' }).click()
  await expect(panel).toContainText('坐姿绳索划船 · 热身 1/2')
  await cable.getByRole('button', { name: '去掉热身' }).click()
  await expect(panel).toContainText('坐姿绳索划船 · 组 1/3')
})
