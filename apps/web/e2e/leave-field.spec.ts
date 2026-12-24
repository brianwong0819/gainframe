import { expect, type Locator, type Page, test } from '@playwright/test'

import { putPlan } from './seed'

// Typing a number, and the tap that ends typing (M1-23). Measured in WebKit
// before the fix: typed digits joined the old number, and a tap from a text
// field onto a docked button was pressed on the button and released on the tab
// bar, because the dock moves up when the field loses focus.
test.use({ locale: 'zh-CN' })

const BENCH = '00000000-0000-7000-8000-000000000001'

// A slow tap at a point of the element: the press, a pause, the release. The
// element must not move in between; Chromium would still count the tap.
async function tap(page: Page, target: Locator, atX = 0.5): Promise<void> {
  const box = await target.boundingBox()
  if (box === null) throw new Error('The target is not on the screen')
  await page.mouse.move(box.x + box.width * atX, box.y + box.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(100)
  expect((await target.boundingBox())?.y).toBeCloseTo(box.y, 0)
  await page.mouse.up()
}

// Taps a number and waits until all of it is selected, sooner than anyone types.
async function tapNumber(page: Page, field: Locator, atX = 0.5): Promise<void> {
  await tap(page, field, atX)
  await expect(field).toBeFocused()
  await expect
    .poll(() =>
      field.evaluate((input: HTMLInputElement) =>
        input.value.slice(input.selectionStart ?? 0, input.selectionEnd ?? 0),
      ),
    )
    .toBe(await field.inputValue())
}

async function startWorkout(page: Page, sets: number): Promise<void> {
  await page.goto('/workout')
  await expect(page.getByRole('button', { name: '开始训练' })).toBeEnabled()
  await putPlan(page, '推日', [BENCH], sets)
  await page.reload()
  await page.getByRole('button', { name: '开始「推日」' }).click()
  await expect(page.locator('.set-panel')).toContainText(`组 1/${String(sets)}`)
}

// The caret lands before, in or after the old number depending on the finger.
for (const atX of [0.2, 0.5, 0.8]) {
  test(`digits typed after a tap at ${String(atX)} of a stepper replace its number`, async ({
    page,
  }) => {
    await page.goto('/settings/weight-steps')
    const step = page.getByRole('textbox', { name: '哑铃每次加减' })
    await expect(step).toHaveValue('2')
    await tapNumber(page, step, atX)
    await page.keyboard.type('8')
    await expect(step).toHaveValue('8')
    // A second tap places the caret, so a digit can be added to the number.
    await tap(page, step, 0.95)
    await page.keyboard.type('5')
    await expect(step).toHaveValue('85')
  })
}

test('a tap from the food search onto the save button saves the meal', async ({ page }) => {
  await page.goto('/food/add')
  const search = page.getByRole('searchbox', { name: '搜索食物' })
  // Enough results that the dock stands on the tab bar, not under a short list.
  await search.fill('饭')
  await page
    .getByRole('button', { name: /^加一份/ })
    .first()
    .click()
  await tap(page, search)
  await expect(page.getByRole('navigation', { name: '主导航' })).toBeHidden()
  await tap(page, page.getByRole('button', { name: /^记入.* · 1 项/ }))
  await expect(page).toHaveURL(/\/food\/?$/)
  // The tab bar is back once the field is left.
  await expect(page.getByRole('navigation', { name: '主导航' })).toBeVisible()
})

test('a tap from a typed weight onto the done button completes the set', async ({ page }) => {
  // Enough sets that the panel is docked: under a short page it grows downward
  // when the typed weight adds the plates row.
  await startWorkout(page, 8)
  const panel = page.locator('.set-panel')
  const weight = panel.getByRole('textbox', { name: '第 1 组重量' })
  await tapNumber(page, weight)
  await page.keyboard.type('60')
  await expect(weight).toHaveValue('60')
  // The dock moves down once, for the keyboard; on a busy machine it does so late.
  await expect(page.getByRole('navigation', { name: '主导航' })).toBeHidden()
  await tap(page, panel.getByRole('button', { name: '完成第 1 组' }))
  await expect(page.getByRole('button', { name: '取消完成第 1 组' })).toBeAttached()
  await expect(page.locator('main')).toContainText('60')
})

// The new set used to take the panel once it was stored, whatever was picked
// in the meantime (L-109). Both clicks run in one task, before any write.
test('a set picked right after adding one keeps the panel', async ({ page }) => {
  await startWorkout(page, 3)
  const second = page.getByRole('button', { name: '组 2', exact: true })
  await second.evaluate((row: HTMLElement) => {
    const add = [...document.querySelectorAll('button')].find(
      ({ textContent }) => textContent === '加一组',
    )
    add?.click()
    row.click()
  })
  await expect(page.getByRole('button', { name: '组 4', exact: true })).toBeVisible()
  // Long enough for the stored set to have taken the panel.
  await page.waitForTimeout(300)
  await expect(second).toHaveAttribute('aria-pressed', 'true')
})
