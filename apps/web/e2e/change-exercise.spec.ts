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

// The sample's latest workout; returns the button of its first exercise and that
// exercise's name.
async function openLatest(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: '看示例数据' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
  await page.goto('/workout/history')
  await page.getByRole('main').getByRole('listitem').getByRole('link').first().click()
  const change = page.getByRole('button', { name: /^换动作：/ }).first()
  await expect(change).toBeVisible()
  const from = ((await change.getAttribute('aria-label')) ?? '').replace('换动作：', '')
  return { change, from }
}

test('an exercise is changed in a past workout with its sets, and put back', async ({ page }) => {
  const { change, from } = await openLatest(page)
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

test('a second tap while the sheet closes changes nothing more', async ({ page }) => {
  const { change, from } = await openLatest(page)
  await change.click()
  const rows = page.getByRole('dialog').getByRole('listitem').getByRole('button')
  await expect(rows.nth(1)).toBeVisible()
  const picked = await rows.first().locator('span').first().innerText()
  await rows.evaluateAll((buttons) => {
    for (const button of buttons.slice(0, 2)) if (button instanceof HTMLElement) button.click()
  })
  await expect(page.getByText(`已换成${picked}`)).toBeVisible()
  await expect(card(page, picked)).toHaveCount(1)
  await expect(card(page, from)).toHaveCount(0)
})

// Which set stands under the button depends on the screen and the weights, so
// the room for a full tap target is measured rather than one overlap (L-137).
test('the button to change an exercise leaves the sets their whole tap target', async ({
  page,
}) => {
  await openLatest(page)
  const overlaps = await page
    .getByRole('main')
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading') })
    .evaluateAll((cards) =>
      cards.map((element) => {
        const button = element.querySelector('button.tap-area')?.getBoundingClientRect()
        const sets = element.querySelector('ol')?.getBoundingClientRect()
        if (button === undefined || sets === undefined) throw new Error('no button or no sets')
        return Math.round(button.top + button.height / 2 + 22 - sets.top)
      }),
    )
  expect(overlaps.length).toBeGreaterThan(0)
  expect(Math.max(...overlaps)).toBeLessThanOrEqual(0)
})
