import { expect, type Page, test } from '@playwright/test'

// ROADMAP M4-02: the day's weight is logged from Today in two taps, through
// the weigh-in sheet, and a second weigh-in the same day replaces the first.
test.use({ locale: 'zh-CN' })

test('Today logs the day weight in two taps and corrects it', async ({ page }) => {
  await page.goto('/')
  const card = page.locator('section').filter({ has: page.getByRole('heading', { name: '体重' }) })
  await expect(card).toContainText('每天起床后称一次')

  await card.getByRole('button', { name: '记体重' }).click()
  const sheet = page.getByRole('dialog', { name: '记体重' })
  // A weight-only weigh-in shows no composition fields until asked for.
  await expect(sheet.getByText('体脂率 · %')).toHaveCount(0)
  await sheet.getByRole('button', { name: '加 0.1 公斤' }).click()
  await sheet.getByRole('button', { name: '记下 65.1 kg' }).click()
  await expect(sheet).toBeHidden()
  await expect(card).toContainText('65.1kg')
  await expect(card).toContainText('再称 6 天就能看到 7 日平均。')

  await card.getByRole('button', { name: '修改' }).click()
  await expect(sheet).toContainText('今天已记 65.1 kg')
  await sheet.getByRole('button', { name: '减 0.1 公斤' }).click()
  await sheet.getByRole('button', { name: '减 0.1 公斤' }).click()
  await sheet.getByRole('button', { name: '记下 64.9 kg' }).click()
  await expect(card).toContainText('64.9kg')
  await expect(card).toContainText('再称 6 天')
})

const listOf = (page: Page) =>
  page.locator('section').filter({ has: page.getByRole('button', { name: /^每次称重/ }) })
const sheetOf = (page: Page) => page.getByRole('dialog', { name: '记体重' })

async function type(page: Page, weight: string) {
  const field = sheetOf(page).getByRole('textbox', { name: '体重（公斤）' })
  await field.fill(weight)
  await field.press('Enter')
  await expect(field).toHaveValue(weight)
}

// The weight page on the sample, with every weigh-in shown.
async function openList(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: '看示例数据' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
  await page.goto('/progress/weight')
  await page.getByRole('button', { name: /^每次称重/ }).click()
  await expect(listOf(page).getByRole('listitem')).toHaveCount(30)
}

// ROADMAP M4-23: one mistyped weight made the app advise eating more for three
// weeks, and nothing could put it right after its day.
test('a wrong weight of an earlier day is asked about, saved, and corrected later', async ({
  page,
}) => {
  await openList(page)
  const main = page.getByRole('main')
  const row = listOf(page).getByRole('listitem').nth(2)
  const sheet = sheetOf(page)
  const before = await main.innerText()
  const right = /(\d+\.\d) kg/.exec(await row.innerText())?.[1] ?? ''
  expect(before).toContain('在目标范围')
  expect(before).not.toContain('改成 2,650 kcal')

  await row.getByRole('button').click()
  await expect(sheet).toContainText('天前')
  await expect(sheet).toContainText(`这天记的是 ${right} kg`)
  await type(page, '54.0')
  await sheet.getByRole('button', { name: '记下 54.0 kg' }).click()
  await expect(sheet.getByRole('status')).toHaveText(
    /^比 \d+月\d+日的 7 日平均 6\d\.\d kg 少 \d+\.\d kg，是 54\.0 吗？$/,
  )
  await expect(row).toContainText(`${right} kg`)
  await sheet.getByRole('button', { name: '没错，记下 54.0 kg' }).click()
  await expect(sheet).toBeHidden()
  await expect(row).toContainText('54.0 kg')
  await expect(main).toContainText('在往下掉')
  await expect(main).toContainText('改成 2,650 kcal')

  // The right weight is saved without a question, and every conclusion returns.
  await row.getByRole('button').click()
  await type(page, right)
  await sheet.getByRole('button', { name: `记下 ${right} kg` }).click()
  await expect(sheet).toBeHidden()
  await expect.poll(() => main.innerText()).toBe(before)
})

test('a weight near the average is saved at once', async ({ page }) => {
  await openList(page)
  const row = listOf(page).getByRole('listitem').nth(2)
  await row.getByRole('button').click()
  await type(page, '63.2')
  await sheetOf(page).getByRole('button', { name: '记下 63.2 kg' }).click()
  await expect(sheetOf(page)).toBeHidden()
  await expect(row).toContainText('63.2 kg')
})

test('a forgotten day is added from Today, and deleted again', async ({ page }) => {
  await page.goto('/')
  const card = page.locator('section').filter({ has: page.getByRole('heading', { name: '体重' }) })
  await card.getByRole('button', { name: '记体重' }).click()
  const sheet = sheetOf(page)
  await expect(sheet.getByRole('button', { name: '后一天' })).toBeDisabled()

  // The weight comes first, then the day it belongs to: it is kept, and the
  // arrows stay under the finger.
  await type(page, '56.3')
  const back = sheet.getByRole('button', { name: '前一天' })
  const place = await back.boundingBox()
  await back.click()
  await expect(sheet).toContainText('昨天 · ')
  expect(await back.boundingBox()).toEqual(place)
  await sheet.getByRole('button', { name: '记下 56.3 kg' }).click()
  await expect(sheet).toBeHidden()
  await expect(card).toContainText('56.3kg')

  // Today is still open to its own weight, prefilled with the day before.
  await card.getByRole('button', { name: '记体重' }).click()
  await expect(sheet).toContainText('已填上次的 56.3 kg')
  await expect(sheet.getByRole('button', { name: '删除这次体重' })).toHaveCount(0)
  await back.click()
  await expect(sheet).toContainText('这天记的是 56.3 kg')
  expect(await back.boundingBox()).toEqual(place)
  await sheet.getByRole('button', { name: '删除这次体重' }).click()
  await sheet.getByRole('button', { name: '再点一次删除' }).click()
  await expect(sheet).toBeHidden()
  await expect(card).toContainText('每天起床后称一次')
})

test('changing only the weight keeps the figures of a scan', async ({ page }) => {
  await page.goto('/')
  const card = page.locator('section').filter({ has: page.getByRole('heading', { name: '体重' }) })
  await card.getByRole('button', { name: '记体重' }).click()
  const sheet = sheetOf(page)
  await sheet.getByRole('button', { name: '加体脂率、骨骼肌量' }).click()
  await sheet.getByRole('button', { name: '体脂率加 0.1' }).click()
  await sheet.getByRole('button', { name: /^记下/ }).click()
  await expect(sheet).toBeHidden()

  const scan = sheet.getByRole('button', { name: /^体脂率 15\.1% · 骨骼肌量/ })
  await card.getByRole('button', { name: '修改' }).click()
  await expect(scan).toBeVisible()
  await sheet.getByRole('button', { name: '加 0.1 公斤' }).click()
  await sheet.getByRole('button', { name: '记下 65.1 kg' }).click()
  await expect(sheet).toBeHidden()
  await expect(card).toContainText('65.1kg')
  await card.getByRole('button', { name: '修改' }).click()
  await expect(scan).toBeVisible()
})
