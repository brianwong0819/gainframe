import { expect, type Page, test } from '@playwright/test'

// Sets logged under the wrong exercise are put under the right one from the past
// workout's page (ROADMAP M1-35).
test.use({ locale: 'zh-CN' })

const card = (page: Page, name: string) =>
  page
    .getByRole('main')
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading', { name, exact: true }) })
const setsOf = (page: Page, name: string) =>
  card(page, name).getByRole('button', { name: /^编辑第 \d 组/ })
const labels = (page: Page, name: string) =>
  setsOf(page, name).evaluateAll((buttons) => buttons.map((b) => b.getAttribute('aria-label')))

test('an exercise is changed in a past workout with its sets, and put back', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '看示例数据' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
  await page.goto('/workout/history')
  await page.getByRole('main').getByRole('listitem').getByRole('link').first().click()
  const change = page.getByRole('button', { name: /^换动作：/ }).first()
  await expect(change).toBeVisible()
  const from = ((await change.getAttribute('aria-label')) ?? '').replace('换动作：', '')
  const before = await labels(page, from)
  expect(before.length).toBeGreaterThan(0)

  await change.click()
  const sheet = page.getByRole('dialog', { name: '这些组是哪个动作？' })
  await expect(sheet).toContainText(`「${from}」的 ${String(before.length)} 组会移过去`)
  // A bodyweight exercise stores the added load, so it cannot take these sets.
  await sheet.getByRole('searchbox').fill('引体向上')
  await expect(sheet.getByRole('button', { name: /^引体向上/ })).toHaveCount(0)
  // An exercise the sample never uses.
  await sheet.getByRole('searchbox').fill('T 杠划船')
  await sheet.getByRole('button', { name: /^T 杠划船/ }).click()
  await expect(sheet).toBeHidden()

  await expect(setsOf(page, 'T 杠划船')).toHaveCount(before.length)
  expect(await labels(page, 'T 杠划船')).toEqual(before)
  await expect(card(page, from)).toHaveCount(0)

  await page.getByRole('button', { name: '撤销', exact: true }).click()
  await expect(setsOf(page, from)).toHaveCount(before.length)
  expect(await labels(page, from)).toEqual(before)
  await expect(card(page, 'T 杠划船')).toHaveCount(0)
})
