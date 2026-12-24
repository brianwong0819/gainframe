import { expect, type Page, test } from '@playwright/test'

import { putPlan } from './seed'

// ROADMAP M9-08: an exercise whose machine is taken is swapped in two taps, for
// this workout only. Its completed sets stay with it, a superset keeps
// alternating, and the toast puts the swap back.
test.use({ locale: 'zh-CN' })

const BENCH = '00000000-0000-7000-8000-000000000001'
const ROW = '00000000-0000-7000-8000-000000000017'

const card = (page: Page, name: string) =>
  page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name, exact: true }) })
    .last()
const actions = (page: Page, name: string) => page.getByRole('button', { name: `${name} 的选项` })
const dialog = (page: Page) => page.getByRole('dialog')

async function swap(page: Page, from: string, to: RegExp) {
  await actions(page, from).last().click()
  await dialog(page).getByRole('button', { name: to }).click()
  await expect(dialog(page)).toBeHidden()
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
  await putPlan(page, '推', [BENCH, ROW], 3)
  // Dexie does not see rows written straight into IndexedDB until the page loads again.
  await page.goto('/workout')
  await page.getByRole('button', { name: '开始「推」' }).click()
  await expect(actions(page, '杠铃卧推')).toBeVisible()
})

test('two taps swap an exercise, and the toast puts it back', async ({ page }) => {
  await swap(page, '杠铃卧推', /^哑铃卧推/)
  const dumbbell = card(page, '哑铃卧推')
  await expect(dumbbell.getByRole('button', { name: '完成第 3 组' })).toBeVisible()
  await expect(page.locator('.set-panel')).toContainText('哑铃卧推 · 组 1')
  await expect(actions(page, '杠铃卧推')).toBeHidden()

  await page.getByRole('button', { name: '撤销', exact: true }).click()
  await expect(card(page, '杠铃卧推').getByRole('button', { name: '完成第 3 组' })).toBeVisible()
  await expect(actions(page, '哑铃卧推')).toBeHidden()
})

test('a completed set stays with the old exercise, and the plan keeps it', async ({ page }) => {
  await page.locator('.set-panel').getByRole('button', { name: '完成第 1 组' }).click()
  const rest = page.getByRole('dialog', { name: '组间休息' })
  await expect(rest).toBeVisible()
  await rest.getByRole('button', { name: '关闭' }).click()
  await expect(rest).toBeHidden()

  await actions(page, '杠铃卧推').click()
  await expect(dialog(page)).toContainText('已完成的 1 组留在「杠铃卧推」')
  // Any other exercise comes from the library.
  await dialog(page).getByRole('button', { name: '从动作库选别的' }).click()
  await dialog(page).getByRole('searchbox').fill('器械推胸')
  await dialog(page)
    .getByRole('button', { name: /^器械推胸/ })
    .click()
  await expect(dialog(page)).toBeHidden()

  const machine = card(page, '器械推胸')
  await expect(machine.getByRole('button', { name: '完成第 2 组' })).toBeVisible()
  await expect(machine.getByRole('button', { name: '完成第 3 组' })).toBeHidden()
  await expect(page.locator('.set-panel')).toContainText('器械推胸 · 组 1')
  await page.getByRole('button', { name: /^杠铃卧推.*1\/1 组$/ }).click()
  await expect(
    card(page, '杠铃卧推').getByRole('button', { name: '取消完成第 1 组' }),
  ).toBeVisible()
  await expect(card(page, '杠铃卧推').getByRole('button', { name: '完成第 2 组' })).toBeHidden()

  await page.goto('/workout/plans')
  await page.getByRole('link', { name: /我的计划/ }).click()
  await expect(page.getByText('杠铃卧推')).toBeVisible()
  await expect(page.getByText('器械推胸')).toBeHidden()
})

test('a superset swapped after its first round keeps alternating', async ({ page }) => {
  await actions(page, '杠铃卧推').click()
  await dialog(page).getByRole('button', { name: '和「坐姿绳索划船」组成超级组' }).click()
  await expect(dialog(page).getByRole('heading', { name: '超级组 A' })).toBeVisible()
  await dialog(page).getByRole('button', { name: '关闭' }).click()
  await expect(dialog(page)).toBeHidden()
  const panel = page.locator('.set-panel')
  await panel.getByRole('button', { name: '完成第 1 组' }).click()
  await expect(panel).toContainText('A2 · 坐姿绳索划船 · 组 1')
  await panel.getByRole('button', { name: '完成第 1 组' }).click()
  const rest = page.getByRole('dialog', { name: '组间休息' })
  await expect(rest).toBeVisible()
  await rest.getByRole('button', { name: '关闭' }).click()
  await expect(rest).toBeHidden()

  await swap(page, '杠铃卧推', /^哑铃卧推/)
  const later = page.getByRole('region', { name: '超级组 B · 轮流做' })
  await expect(later).toContainText('第 1/2 轮')
  await expect(panel).toContainText('B1 · 哑铃卧推 · 组 1')
  await panel.getByRole('button', { name: '完成第 1 组' }).click()
  await expect(panel).toContainText('B2 · 坐姿绳索划船 · 组 1')
})
