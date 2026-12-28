import { expect, type Page, test } from '@playwright/test'

import { completePanelSet } from './complete-set'
import { putPlan } from './seed'

// ROADMAP M1-22: one exercise (or superset) of the workout is open at a time,
// the others are rows, and logging takes no more taps than with every set
// table open: none between exercises in order, one to go to another exercise.
test.use({ locale: 'zh-CN' })

const BENCH = '00000000-0000-7000-8000-000000000001'
const SQUAT = '00000000-0000-7000-8000-000000000033'
const ROW = '00000000-0000-7000-8000-000000000017'

const panel = (page: Page) => page.locator('.set-panel')
const row = (page: Page, name: string, sets: string) =>
  page.getByRole('button', { name: new RegExp(`^(A\\d )?${name}.*${sets} 组$`) })
// The names of the open exercises: only they have an options button.
const open = (page: Page) => page.getByRole('main').getByRole('button', { name: /的选项$/ })

async function start(page: Page, exerciseIds: string[], sets: number) {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
  await putPlan(page, '推', exerciseIds, sets)
  // Dexie does not see rows written straight into IndexedDB until the page loads again.
  await page.goto('/workout')
  await page.getByRole('button', { name: '开始「推」' }).click()
  await expect(panel(page)).toBeVisible()
}

// One tap on the panel's button, then one to end the rest, when one starts.
async function completeSet(page: Page, set: string, rests = true) {
  await expect(panel(page)).toContainText(set)
  await completePanelSet(page)
  if (!rests) return
  const rest = page.getByRole('dialog', { name: '组间休息' })
  await rest.getByRole('button', { name: '开始下一组' }).click()
  await expect(rest).toBeHidden()
}

test('a day in order opens each exercise when the one before it is finished', async ({ page }) => {
  await start(page, [BENCH, ROW], 2)
  await expect(open(page)).toHaveAccessibleName('杠铃卧推 的选项')
  await expect(row(page, '坐姿绳索划船', '0/2')).toBeVisible()

  await completeSet(page, '杠铃卧推 · 组 1/2')
  await completeSet(page, '杠铃卧推 · 组 2/2')
  await expect(open(page)).toHaveAccessibleName('坐姿绳索划船 的选项')
  await expect(row(page, '杠铃卧推', '2/2')).toBeVisible()
  await completeSet(page, '坐姿绳索划船 · 组 1/2')
  await completeSet(page, '坐姿绳索划船 · 组 2/2', false)

  // The last exercise stays open under the finish prompt.
  await expect(page.locator('.dock-panel')).toContainText('4 组全部完成')
  await expect(open(page)).toHaveAccessibleName('坐姿绳索划船 的选项')
})

test('an exercise started out of order is finished first, also after a reload', async ({
  page,
}) => {
  await start(page, [BENCH, ROW], 2)
  await row(page, '坐姿绳索划船', '0/2').click()
  await completeSet(page, '坐姿绳索划船 · 组 1/2')
  await page.reload()
  await expect(open(page)).toHaveAccessibleName('坐姿绳索划船 的选项')
  await completeSet(page, '坐姿绳索划船 · 组 2/2')
  await expect(panel(page)).toContainText('杠铃卧推 · 组 1/2')
  await expect(open(page)).toHaveAccessibleName('杠铃卧推 的选项')
})

test('an exercise with nothing done stays open when its set is deleted or its swap undone', async ({
  page,
}) => {
  await start(page, [BENCH, ROW], 3)
  await completeSet(page, '杠铃卧推 · 组 1/3')
  await row(page, '坐姿绳索划船', '0/3').click()
  await expect(panel(page)).toContainText('坐姿绳索划船 · 组 1/3')
  await page.getByRole('button', { name: '类型 · RPE' }).click()
  await page.getByRole('dialog').getByRole('button', { name: '从这次训练删除这一组' }).click()
  await expect(panel(page)).toContainText('坐姿绳索划船 · 组 1/2')

  await open(page).click()
  await page.getByRole('dialog').getByRole('button', { name: / · / }).first().click()
  await expect(row(page, '坐姿绳索划船', '0/2')).toBeHidden()
  await expect(panel(page)).not.toContainText('坐姿绳索划船')
  await page.getByRole('button', { name: '撤销', exact: true }).click()
  await expect(panel(page)).toContainText('坐姿绳索划船 · 组 1/2')
  await expect(open(page)).toHaveAccessibleName('坐姿绳索划船 的选项')
})

test('a finished exercise opens for a correction while the panel waits', async ({ page }) => {
  await start(page, [BENCH, ROW], 1)
  await completeSet(page, '杠铃卧推 · 组 1/1')
  await row(page, '杠铃卧推', '1/1').click()
  await expect(open(page)).toHaveAccessibleName('杠铃卧推 的选项')
  await expect(panel(page)).toContainText('坐姿绳索划船 · 组 1/1')
  await page.getByRole('button', { name: '组 1', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: '杠铃卧推 · 组 1' })
  await sheet.getByRole('button', { name: '第 1 组加次数' }).click()
  await sheet.getByRole('button', { name: '关闭' }).click()
  await expect(sheet).toBeHidden()

  // A set taken back is the one the panel edits next.
  await page.getByRole('button', { name: '取消完成第 1 组' }).click()
  await expect(panel(page)).toContainText('杠铃卧推 · 组 1/1')
  await completeSet(page, '杠铃卧推 · 组 1/1')
  await completeSet(page, '坐姿绳索划船 · 组 1/1', false)
  await expect(page.locator('.dock-panel')).toContainText('2 组全部完成')
})

test('a superset opens and closes as one', async ({ page }) => {
  await start(page, [BENCH, ROW, SQUAT], 2)
  await page.getByRole('button', { name: '杠铃卧推 的选项' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: '和「坐姿绳索划船」组成超级组' }).click()
  await expect(dialog.getByRole('heading', { name: '超级组 A' })).toBeVisible()
  await dialog.getByRole('button', { name: '关闭' }).click()
  await expect(dialog).toBeHidden()
  await expect(open(page)).toHaveCount(2)

  await completeSet(page, 'A1 · 杠铃卧推 · 组 1/2', false)
  // Leaving and coming back continues the round.
  await page.getByRole('heading', { level: 2 }).last().getByRole('button').click()
  await expect(open(page)).toHaveCount(1)
  await row(page, '杠铃卧推', '1/2').click()
  await expect(open(page)).toHaveCount(2)
  await completeSet(page, 'A2 · 坐姿绳索划船 · 组 1/2')
  await completeSet(page, 'A1 · 杠铃卧推 · 组 2/2', false)
  await completeSet(page, 'A2 · 坐姿绳索划船 · 组 2/2')
  await expect(open(page)).toHaveCount(1)
  await expect(row(page, '杠铃卧推', '2/2')).toBeVisible()
  await expect(row(page, '坐姿绳索划船', '2/2')).toBeVisible()
})

test('the second of two quick taps on a row does not press the card it opened', async ({
  page,
}) => {
  await start(page, [BENCH, ROW], 3)
  const cable = row(page, '坐姿绳索划船', '0/3')
  // Out from under the set panel, where a tap reaches it.
  await cable.evaluate((element) => {
    window.scrollBy(0, element.getBoundingClientRect().top - 60)
  })
  const box = await cable.boundingBox()
  if (box === null) throw new Error('the row is not shown')
  // At the top right, where an open card has its options button.
  const [x, y] = [box.x + box.width - 24, box.y + 24]
  // The buttons pressed; a sheet opens too late to check for its absence.
  await page.evaluate(() => {
    const pressed: string[] = []
    Object.assign(window, { pressed })
    addEventListener(
      'click',
      ({ target }) => {
        const button = target instanceof Element ? target.closest('button') : null
        if (button) pressed.push(button.ariaLabel ?? button.innerText)
      },
      true,
    )
  })
  await page.mouse.click(x, y)
  await page.mouse.click(x, y)
  await expect(open(page)).toHaveAccessibleName('坐姿绳索划船 的选项')
  const pressed = await page.evaluate(() => (window as unknown as { pressed: string[] }).pressed)
  expect(pressed).toEqual([expect.stringMatching(/^坐姿绳索划船/)])
})
