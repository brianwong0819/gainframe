import { expect, type Page, test } from '@playwright/test'

// What was forgotten is added to a finished workout from its page in History
// (ROADMAP M1-34). The test runs in Chinese, the language the export renders.
test.use({ locale: 'zh-CN' })

// The sample's latest workout, opened from History.
async function openLatest(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: '看示例数据' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
  await page.goto('/workout/history')
  await page.getByRole('main').getByRole('listitem').getByRole('link').first().click()
  await expect(page.getByText('点一组可修改或删除，点 + 补上漏记的。')).toBeVisible()
}

const card = (page: Page, name: string) =>
  page.getByRole('main').getByRole('listitem').filter({ hasText: name }).first()

test('a forgotten set counts once it is logged, not when it is offered', async ({ page }) => {
  await openLatest(page)
  const sets = page.getByRole('definition').nth(2)
  const before = Number(await sets.textContent())
  const add = page.getByRole('button', { name: /^加一组：/ }).first()

  await add.click()
  const sheet = page.getByRole('dialog', { name: /^第 \d 组 · / })
  await expect(sheet.getByRole('button', { name: /^记入 · / })).toBeVisible()
  await sheet.getByRole('button', { name: '关闭' }).click()
  await expect(sheet).toBeHidden()
  await expect(sets).toHaveText(String(before))

  await add.click()
  await sheet.getByRole('button', { name: /^记入 · / }).click()
  await expect(sheet).toBeHidden()
  await expect(sets).toHaveText(String(before + 1))
})

test('a forgotten exercise is added with its sets, one tap each after the first', async ({
  page,
}) => {
  await openLatest(page)
  const sets = page.getByRole('definition').nth(2)
  const before = Number(await sets.textContent())
  await page.getByRole('button', { name: '添加动作' }).click()
  await page.getByRole('searchbox').fill('哑铃侧平举')
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^哑铃侧平举/ })
    .click()
  const first = page.getByRole('dialog', { name: '第 1 组 · 哑铃侧平举' })
  const weight = first.getByRole('textbox', { name: '第 1 组重量' })
  await weight.fill('8')
  await weight.press('Enter')
  await expect(first.getByRole('button', { name: /^记入 · 8 kg/ })).toBeVisible()
  await first.getByRole('button', { name: '记入，再加一组' }).click()
  const second = page.getByRole('dialog', { name: '第 2 组 · 哑铃侧平举' })
  await second.getByRole('button', { name: /^记入 · 8 kg/ }).click()
  await expect(second).toBeHidden()
  await expect(sets).toHaveText(String(before + 2))
  await expect(
    card(page, '哑铃侧平举').getByRole('button', { name: /^编辑第 \d 组：8 kg/ }),
  ).toHaveCount(2)
})
