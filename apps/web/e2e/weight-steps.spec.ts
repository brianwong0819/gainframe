import { expect, test } from '@playwright/test'

// ROADMAP M4-09: the weight stepper's jump per equipment is a setting, because
// racks differ between gyms (bw's dumbbells go up by 2.5 kg, not the default 2).
test.use({ locale: 'zh-CN' })

test('a dumbbell step set to 2.5 kg moves the workout stepper by 2.5 kg', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: '设置' }).click()
  await page.getByRole('link', { name: /^每次加多少/ }).click()
  await expect(page).toHaveURL(/\/settings\/weight-steps\/?$/)

  const dumbbell = page.getByRole('textbox', { name: '哑铃每次加减' })
  await expect(dumbbell).toHaveValue('2')
  await page.getByRole('button', { name: '哑铃加大一档' }).click()
  await expect(dumbbell).toHaveValue('2.5')
  await expect(page.getByText('默认 2', { exact: true })).toBeVisible()
  // The pound steps are separate.
  await page.getByRole('button', { name: 'lb' }).click()
  await expect(dumbbell).toHaveValue('5')

  await page.goto('/workout')
  await page.getByRole('button', { name: '开始训练' }).click()
  await page.getByRole('button', { name: '添加动作' }).click()
  await page.getByRole('searchbox').fill('哑铃卧推')
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^哑铃卧推/ })
    .click()
  // Steps, not typing: where a tap leaves the caret in the field differs by engine.
  const heavier = page.getByRole('button', { name: '第 1 组加重量' })
  await heavier.click()
  await heavier.click()
  await expect(page.getByRole('textbox', { name: '第 1 组重量' })).toHaveValue('5')
})
