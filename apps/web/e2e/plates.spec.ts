import { expect, type Page, test } from '@playwright/test'

import { put, putPlan, uuidv7 } from './seed'

// ROADMAP M1-18: the set panel says what to load on each side of the bar, and
// one tap on it changes the bar.
test.use({ locale: 'zh-CN' })

const BENCH = '00000000-0000-7000-8000-000000000001'
const ROW = '00000000-0000-7000-8000-000000000017'
const SMITH_SQUAT = '00000000-0000-7000-8000-000000000115'

const plateRow = (page: Page) => page.locator('.set-panel').getByRole('button', { name: /每边/ })

async function start(page: Page, exerciseId: string, tables: Record<string, unknown[]> = {}) {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
  await putPlan(page, '推', [exerciseId], 3)
  if (Object.keys(tables).length > 0) await put(page, tables)
  // Dexie does not see rows written straight into IndexedDB until the page loads again.
  await page.goto('/workout')
  await page.getByRole('button', { name: '开始「推」' }).click()
}

async function setWeight(page: Page, value: string) {
  const weight = page.getByRole('textbox', { name: '第 1 组重量' })
  await weight.fill(value)
  await weight.press('Enter')
  await expect(weight).toHaveValue(value)
}

test('the plates follow the weight, the bar and the unit', async ({ page }) => {
  await start(page, BENCH)
  await expect(plateRow(page)).toContainText('空杆就够')
  await setWeight(page, '15')
  await expect(plateRow(page)).toContainText('比空杆还轻')
  await setWeight(page, '75')
  await expect(plateRow(page)).toContainText('20 + 5 + 2.5')
  await setWeight(page, '110')
  await expect(plateRow(page)).toContainText('2×20 + 5')
  await setWeight(page, '61')
  await expect(plateRow(page)).toContainText('只能配 60 或 62.5')
  await setWeight(page, '20')
  await expect(plateRow(page)).toContainText('空杆就够')

  await setWeight(page, '75')
  await plateRow(page).click()
  const sheet = page.getByRole('dialog', { name: '杆重 · 杠铃卧推' })
  await sheet.getByRole('button', { name: '15', exact: true }).click()
  await expect(sheet.getByRole('textbox', { name: '杆重' })).toHaveValue('15')
  await sheet.getByRole('button', { name: '关闭' }).click()
  await expect(sheet).toBeHidden()
  await expect(plateRow(page)).toContainText('杆 15')
  await expect(plateRow(page)).toContainText('20 + 10')

  // Pounds have their own bar and plates.
  await page.getByRole('button', { name: /这个动作改用 lb/ }).click()
  await expect(plateRow(page)).toContainText('杆 45')
  await setWeight(page, '190')
  await expect(plateRow(page)).toContainText('45 + 25 + 2.5')
})

test('a finer weight step of the barbell adds a smaller plate', async ({ page }) => {
  const at = Date.parse('2026-11-01T00:00:00Z')
  const instant = new Date(at).toISOString()
  await start(page, BENCH, {
    weightSteps: [
      {
        id: uuidv7(at),
        userId: null,
        createdAt: instant,
        updatedAt: instant,
        deletedAt: null,
        equipment: 'barbell',
        weightUnit: 'kg',
        step: 1,
      },
    ],
  })
  await setWeight(page, '61')
  await expect(plateRow(page)).toContainText('20 + 0.5')
})

test('a Smith machine asks for its bar once', async ({ page }) => {
  await start(page, SMITH_SQUAT)
  await setWeight(page, '60')
  await expect(plateRow(page)).toContainText('先设杆重')
  await plateRow(page).click()
  const sheet = page.getByRole('dialog', { name: '杆重 · 史密斯深蹲' })
  const bar = sheet.getByRole('textbox', { name: '杆重' })
  await bar.fill('7.5')
  await bar.press('Enter')
  await expect(bar).toHaveValue('7.5')
  await sheet.getByRole('button', { name: '关闭' }).click()
  await expect(sheet).toBeHidden()
  await setWeight(page, '57.5')
  await expect(plateRow(page)).toContainText('20 + 5')
  await page.reload()
  await expect(plateRow(page)).toContainText('杆 7.5')
})

test('a cable exercise has no plates to name', async ({ page }) => {
  await start(page, ROW)
  await expect(page.getByRole('textbox', { name: '第 1 组重量' })).toBeVisible()
  await expect(plateRow(page)).toHaveCount(0)
})
