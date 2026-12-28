import { expect, type Page, test } from '@playwright/test'

import { daysPass } from './days-pass'

// ROADMAP M4-26: the goal weight on the weight page.
test.use({ locale: 'zh-CN' })

const row = (page: Page, name: RegExp | string) =>
  page.getByRole('main').getByRole('button', { name })
const sheet = (page: Page) => page.getByRole('dialog', { name: '目标体重' })

async function openWithSample(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: '看示例数据' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
  await page.goto('/progress/weight')
}

async function removeGoal(page: Page) {
  await row(page, /^离 70 kg/).click()
  await sheet(page).getByRole('button', { name: '移除目标' }).click()
  await sheet(page).getByRole('button', { name: '再点一次移除' }).click()
  await expect(sheet(page)).toBeHidden()
}

test('a goal is set in two taps, changed, reached and removed', async ({ page }) => {
  await openWithSample(page)
  await expect(
    row(page, /^离 70 kg 还差 5\.\d kg ?照最近 4 周的速度，大约 \d{4}年\d+月到。$/),
  ).toBeVisible()
  await removeGoal(page)

  // Two taps: the row, then the suggested goal.
  await row(page, /^设目标体重/).click()
  await expect(sheet(page).getByRole('textbox')).toHaveValue('67')
  await sheet(page).getByRole('button', { name: '定为 67 kg' }).click()
  await expect(sheet(page)).toBeHidden()
  await expect(row(page, /^离 67 kg 还差 2\.\d kg/)).toBeVisible()

  // A change, typed; the sheet says what it means before it is saved.
  await row(page, /^离 67 kg/).click()
  await sheet(page).getByRole('textbox').fill('64.8')
  await sheet(page).getByRole('textbox').blur()
  await expect(sheet(page)).toContainText(/比现在的 64\.\d kg 多 0\.\d kg/)
  await sheet(page).getByRole('button', { name: '定为 64.8 kg' }).click()
  await expect(sheet(page)).toBeHidden()
  await expect(row(page, /^离 64.8 kg/)).toBeVisible()

  // Six days on, a heavier morning takes the average past the goal.
  await daysPass(page, 6)
  await page.reload()
  await page.getByRole('button', { name: '记今天体重' }).click()
  const weighIn = page.getByRole('dialog', { name: '记体重' })
  await weighIn.getByRole('textbox').fill('66.5')
  await weighIn.getByRole('textbox').blur()
  await weighIn.getByRole('button', { name: /^记下/ }).click()
  await expect(weighIn).toBeHidden()
  await expect(row(page, /^64.8 kg 的目标到了/)).toBeVisible()

  // The next goal is suggested from today's weight, not from the one reached.
  await row(page, /^64.8 kg 的目标到了/).click()
  await expect(sheet(page).getByRole('textbox')).toHaveValue(/^(69|70)$/)
  await sheet(page).getByRole('button', { name: '移除目标' }).click()
  await sheet(page).getByRole('button', { name: '再点一次移除' }).click()
  await expect(sheet(page)).toBeHidden()
  await page.reload()
  await expect(row(page, /^设目标体重/)).toBeVisible()
})

test('no month is named once the last weigh-in is old', async ({ page }) => {
  await openWithSample(page)
  await expect(row(page, /大约 .*到/)).toBeVisible()
  await daysPass(page, 24)
  await page.reload()
  await expect(
    row(page, /^离 70 kg 还差 5\.\d kg ?最近没有称重，称一次就能估几月到。$/),
  ).toBeVisible()
})

test('the current weight cannot be the goal, and the button keeps its place', async ({ page }) => {
  await openWithSample(page)
  await row(page, /^离 70 kg/).click()
  const field = sheet(page).getByRole('textbox')
  const save = sheet(page).getByRole('button', { name: /^定为/ })
  const top = async () => (await save.boundingBox())?.y
  await expect(sheet(page)).toContainText(/比现在的/)
  const now = /比现在的 (\d+\.\d) kg/.exec(await sheet(page).innerText())?.[1] ?? ''
  await page.waitForTimeout(600)
  const before = await top()
  await field.fill(now)
  await field.blur()
  await expect(sheet(page)).toContainText('加减一点再定')
  await expect(save).toBeDisabled()
  await expect.poll(top).toBeCloseTo(before ?? 0, 0)
})

test('someone without a weigh-in is not asked for a goal', async ({ page }) => {
  await page.goto('/progress/weight')
  await expect(page.getByRole('button', { name: '记今天体重' })).toBeVisible()
  await expect(row(page, /目标体重/)).toHaveCount(0)
})
