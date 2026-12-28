import { expect, type Locator, type Page, test } from '@playwright/test'

// Every stepper that writes to the database counts two quick taps (L-073).
test.use({ locale: 'zh-CN' })

// Both clicks run in one task, so no read can happen between them.
async function tapTwice(button: Locator): Promise<void> {
  await expect(button).toBeEnabled()
  await button.evaluate((element: HTMLElement) => {
    element.click()
    element.click()
  })
}

async function addToPlan(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: '添加动作' }).click()
  await page.getByRole('searchbox').fill(name)
  await page
    .getByRole('dialog')
    .getByRole('button', { name: `加入${name}`, exact: true })
    .click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^完成 · 加了 1/ })
    .click()
  await expect(page.getByRole('dialog')).toBeHidden()
}

test("two quick taps on a logged item's grams both count", async ({ page }) => {
  await page.goto('/food/add')
  await page.getByRole('button', { name: '新建食物' }).click()
  const form = page.getByRole('dialog', { name: '新建食物' })
  await form.getByLabel('名称').fill('希腊酸奶')
  await form.getByLabel('每份克数').fill('150')
  await form.getByLabel('蛋白质 g').fill('15')
  await form.getByLabel('热量 kcal').fill('100')
  await form.getByRole('button', { name: '加入这餐' }).click()
  await expect(form).toBeHidden()
  await page.getByRole('button', { name: /^记入.* · 1 项/ }).click()

  await page.getByRole('button', { name: /^\d.*希腊酸奶/ }).click()
  const sheet = page.getByRole('dialog', { name: '希腊酸奶' })
  const grams = sheet.getByRole('textbox', { name: '希腊酸奶的克数' })
  await expect(grams).toHaveValue('150')
  await tapTwice(sheet.getByRole('button', { name: '增加希腊酸奶' }))
  await expect(grams).toHaveValue('170')
})

test('two quick taps on a weight step both count', async ({ page }) => {
  await page.goto('/settings/weight-steps')
  const step = page.getByRole('textbox', { name: '哑铃每次加减' })
  await expect(step).toHaveValue('2')
  // 2 → 2.5 → 4 along the common steps.
  await tapTwice(page.getByRole('button', { name: '哑铃加大一档' }))
  await expect(step).toHaveValue('4')
})

test("two quick taps on a plan's sets, reps and rest both count", async ({ page }) => {
  await page.goto('/workout/plans')
  await page.getByRole('button', { name: '新建计划' }).click()
  await addToPlan(page, '杠铃深蹲')
  await page.getByRole('button', { name: /^杠铃深蹲 3 组/ }).click()
  const dialog = page.getByRole('dialog')

  await tapTwice(dialog.getByRole('button', { name: '组数加一' }))
  await expect(dialog.getByRole('textbox', { name: '组数' })).toHaveValue('5')
  await tapTwice(dialog.getByRole('button', { name: '最少次数减一' }))
  await expect(dialog.getByRole('textbox', { name: '最少次数' })).toHaveValue('6')
  await tapTwice(dialog.getByRole('button', { name: '休息加 15 秒' }))
  await expect(dialog.locator('output')).toHaveText('3:30')
})

test("two quick taps on a superset's rounds and rest both count", async ({ page }) => {
  await page.goto('/workout/plans')
  await page.getByRole('button', { name: '新建计划' }).click()
  await addToPlan(page, '杠铃卧推')
  await addToPlan(page, '杠铃深蹲')
  await page.getByRole('button', { name: /^杠铃卧推 3 组/ }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: '和「杠铃深蹲」组成超级组' }).click()
  await expect(dialog.getByRole('heading', { name: '超级组 A' })).toBeVisible()
  await expect(dialog.locator('output')).toHaveText('3:00')

  await tapTwice(dialog.getByRole('button', { name: '轮数加一' }))
  await expect(dialog.getByRole('textbox', { name: '轮数' })).toHaveValue('5')
  await tapTwice(dialog.getByRole('button', { name: '休息减 15 秒' }))
  await expect(dialog.locator('output')).toHaveText('2:30')

  // The same rest in the workout started from the day.
  await dialog.getByRole('button', { name: '关闭' }).click()
  await expect(dialog).toBeHidden()
  await page.locator('[data-back-link]').click()
  await page.locator('[data-back-link]').click()
  await page.getByRole('button', { name: '开始「第 1 天」' }).click()
  await page
    .getByRole('region', { name: '超级组 A · 轮流做' })
    .getByRole('button', { name: /轮 · 休息 2:30/ })
    .click()
  await expect(dialog.locator('output')).toHaveText('2:30')
  await tapTwice(dialog.getByRole('button', { name: '多休息 15 秒' }))
  await expect(dialog.locator('output')).toHaveText('3:00')
})
