import { expect, type Page, test } from '@playwright/test'

import { putPlan } from './seed'

// ROADMAP M1-19: a plan day with heavy and light sets of one exercise starts
// each slot from its own weight of last time.
test.use({ locale: 'zh-CN' })

const BENCH = '00000000-0000-7000-8000-000000000001'

const cards = (page: Page) =>
  page.locator('section').filter({ has: page.getByRole('heading', { name: '杠铃卧推' }) })

const panel = (page: Page) => page.locator('.set-panel')

// Logs the panel's set, the first one still to do.
async function logSet(page: Page, weight: string, reps: string) {
  const values = { 重量: weight, 次数: reps }
  for (const [field, value] of Object.entries(values)) {
    const input = panel(page).getByRole('textbox', { name: `第 1 组${field}` })
    await input.fill(value)
    await input.press('Enter')
  }
  const complete = panel(page).getByRole('button', { name: '完成第 1 组' })
  await expect(complete).toContainText(`${weight} kg × ${reps}`)
  await complete.click()
}

test('a day with heavy and light sets of one exercise starts again at both weights', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
  await putPlan(page, '推', [BENCH, BENCH], 1)

  await page.goto('/workout')
  await page.getByRole('button', { name: '开始「推」' }).click()
  await expect(cards(page)).toHaveCount(2)
  await logSet(page, '80', '8')
  await page.getByRole('button', { name: '开始下一组' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await logSet(page, '50', '12')
  await page.getByRole('button', { name: '结束训练' }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: '结束', exact: true }).click()
  await expect(page).toHaveURL(/\/workout\/summary/)

  await page.goto('/workout')
  await page.getByRole('button', { name: '开始「推」' }).click()
  const [heavy, light] = [cards(page).first(), cards(page).last()]
  await expect(heavy.getByRole('listitem')).toContainText('80×8')
  await expect(heavy.getByText(/做满/)).toHaveCount(0)

  const weight = page.getByRole('textbox', { name: '第 1 组重量' })
  await expect(weight).toHaveValue('80')
  await light.getByRole('button', { name: /50 kg × 12/ }).click()
  await expect(weight).toHaveValue('50')
  await expect(light.getByRole('listitem')).toContainText('50×12')
  await expect(light.getByText('上次这组做满 12 次 · 下次再做满就加重量')).toBeVisible()
})
