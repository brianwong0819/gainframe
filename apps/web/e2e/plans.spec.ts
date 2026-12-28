import { expect, test } from '@playwright/test'

import { keepSets } from './complete-set'
import { delayScripts } from './loaded.ts'
import { putPlan } from './seed'

// A plan is made of days in rotation, each with exercises; it is kept on the
// device like a workout (ROADMAP M1-09). The test runs in Chinese, the language
// the static export renders.
test.use({ locale: 'zh-CN' })

test('a new plan with two days and an exercise survives a reload', async ({ page }) => {
  await page.goto('/workout')
  await expect(page.getByRole('link', { name: /训练计划\s*还没有计划/ })).toBeVisible()
  await page.getByRole('link', { name: /^训练计划/ }).click()
  await page.getByRole('button', { name: '新建计划' }).click()
  await expect(page).toHaveURL(/\/workout\/plan\/?#.+$/)

  // The first plan is the current one.
  await expect(page.getByText('这是当前计划')).toBeVisible()
  const name = page.getByRole('textbox', { name: '计划名称' })
  await name.fill('推拉腿')
  await name.press('Enter')
  const firstDay = page.getByRole('textbox', { name: '第 1 天的名称' })
  await firstDay.fill('推')
  await firstDay.press('Enter')
  await page.getByRole('button', { name: '加一天' }).click()
  await expect(page.getByRole('textbox', { name: '第 2 天的名称' })).toHaveValue('第 2 天')

  await page.getByRole('button', { name: '添加动作' }).first().click()
  const dialog = page.getByRole('dialog')
  await page.getByRole('searchbox').fill('杠铃卧推')
  await dialog.getByRole('button', { name: /^杠铃卧推/ }).click()
  // A tap shows the exercise's detail first; back keeps the search.
  await expect(dialog.getByRole('heading', { name: '杠铃卧推' })).toBeVisible()
  await expect(dialog.getByRole('img', { name: /^肌肉示意图。主要：胸/ })).toBeVisible()
  await dialog.getByRole('button', { name: '返回动作列表' }).click()
  await expect(page.getByRole('searchbox')).toHaveValue('杠铃卧推')
  await dialog.getByRole('button', { name: /^杠铃卧推/ }).click()
  await dialog.getByRole('button', { name: '加入「推」' }).click()
  // The list stays for the next exercise; the row's tick takes it out again.
  await expect(dialog.getByRole('button', { name: '去掉杠铃卧推' })).toBeVisible()
  await dialog.getByRole('button', { name: '完成 · 加了 1 个动作' }).click()
  await expect(dialog).toBeHidden()
  // Shown once read back from the database (L-024).
  await expect(page.getByRole('main').getByText('3 组 · 8–12 次')).toBeVisible()
  await expect(name).toHaveValue('推拉腿')

  await page.reload()
  await expect(page.getByRole('textbox', { name: '计划名称' })).toHaveValue('推拉腿')
  await expect(page.getByRole('textbox', { name: '第 1 天的名称' })).toHaveValue('推')
  await expect(page.getByRole('main').getByText('杠铃卧推')).toBeVisible()

  await page.locator('[data-back-link]').click()
  await expect(
    page.getByRole('link', { name: /推拉腿\s*当前\s*2 天循环 · 推 \/ 第 2 天/ }),
  ).toBeVisible()
})

test("an exercise's sets, rep range and rest are kept, and its detail opens", async ({ page }) => {
  await page.goto('/workout/plans')
  await page.getByRole('button', { name: '新建计划' }).click()
  await page.getByRole('button', { name: '添加动作' }).click()
  await page.getByRole('searchbox').fill('杠铃深蹲')
  await page.getByRole('dialog').getByRole('button', { name: '加入杠铃深蹲', exact: true }).click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^完成 · 加了 1/ })
    .click()
  // The picker sheet sits inside the page; wait for it to close before tapping
  // the new row.
  await expect(page.getByRole('dialog')).toBeHidden()
  await page.getByRole('button', { name: /^杠铃深蹲 3 组/ }).click()

  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: '组数加一' }).click()
  // `fill` replaces the value: in WebKit the select-on-focus of a tapped field
  // can be undone by the tap itself, so typed digits would be appended.
  const repsMin = dialog.getByRole('textbox', { name: '最少次数' })
  await repsMin.fill('5')
  await repsMin.press('Enter')
  await expect(repsMin).toHaveValue('5')
  // The high end follows when the low end passes it.
  const repsMax = dialog.getByRole('textbox', { name: '最多次数' })
  await repsMax.fill('4')
  await repsMax.press('Enter')
  await expect(repsMax).toHaveValue('4')
  await dialog.getByRole('button', { name: '休息加 15 秒' }).click()
  await expect(dialog.getByRole('button', { name: '改回默认 3:00' })).toBeVisible()
  // The same detail as the library, and back to the settings.
  await dialog.getByRole('button', { name: '动作详情' }).click()
  await expect(dialog.getByRole('img', { name: /^肌肉示意图。主要：股四头/ })).toBeVisible()
  await dialog.getByRole('button', { name: '返回设置' }).click()
  await expect(dialog.getByRole('textbox', { name: '最多次数' })).toHaveValue('4')
  // WebKit leaves the page behind a modal dialog out of the accessibility tree,
  // so the row is checked once the sheet has closed.
  await dialog.getByRole('button', { name: '关闭' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('main').getByText('4 组 · 4 次 · 休息 3:15')).toBeVisible()

  await page.reload()
  await expect(page.getByRole('main').getByText('4 组 · 4 次 · 休息 3:15')).toBeVisible()
})

test('adding an exercise right after renaming the day shows the new name', async ({ page }) => {
  await page.goto('/workout/plans')
  await page.getByRole('button', { name: '新建计划' }).click()
  const firstDay = page.getByRole('textbox', { name: '第 1 天的名称' })
  await firstDay.fill('推')
  // In one task, so the sheet opens before the new name is stored.
  await firstDay.evaluate((field: HTMLElement) => {
    field.blur()
    const add = [...document.querySelectorAll('button')].find(
      ({ textContent }) => textContent === '添加动作',
    )
    add?.click()
  })
  await expect(page.getByRole('dialog', { name: /推/ })).toBeVisible()
})

test("the Workout tab offers the current plan's next day and starts it", async ({ page }) => {
  await page.goto('/workout/plans')
  await page.getByRole('button', { name: '新建计划' }).click()
  const firstDay = page.getByRole('textbox', { name: '第 1 天的名称' })
  await firstDay.fill('推')
  await firstDay.press('Enter')
  await page.getByRole('button', { name: '添加动作' }).click()
  await page.getByRole('searchbox').fill('杠铃卧推')
  await page.getByRole('dialog').getByRole('button', { name: '加入杠铃卧推', exact: true }).click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^完成 · 加了 1/ })
    .click()
  await expect(page.getByRole('dialog')).toBeHidden()
  // The plan note is saved when its field loses focus, and shown on the row.
  await page.getByRole('button', { name: /^杠铃卧推 3 组/ }).click()
  const note = page.getByRole('dialog').getByRole('textbox', { name: '计划备注' })
  await note.fill('握距比肩宽一指')
  await page.getByRole('dialog').getByRole('button', { name: '关闭' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByRole('main').getByText('握距比肩宽一指')).toBeVisible()
  // The day adds itself up, and the row shows the rest the exercise will get.
  await expect(page.getByText('1 个动作 · 约 10 分钟')).toBeVisible()
  await expect(page.getByRole('button', { name: /^杠铃卧推 3 组/ })).toContainText('休息 3:00')
  await page.getByRole('button', { name: '加一天' }).click()
  await expect(page.getByRole('textbox', { name: '第 2 天的名称' })).toHaveValue('第 2 天')

  await page.locator('[data-back-link]').click()
  await page.locator('[data-back-link]').click()
  await expect(page.getByText('第 1/2 天 · 新计划')).toBeVisible()
  // Three sets of 45 s with the bench press's 3:00 rest, to the nearest five minutes.
  await expect(page.getByText('约 10 分钟')).toBeVisible()
  await page.getByRole('button', { name: '开始「推」' }).click()
  await expect(page).toHaveURL(/\/workout\/session\/?$/)
  await expect(page.getByText('目标 8–12 次')).toBeVisible()
  // The set panel repeats the range under the reps label, so it stays in sight.
  await expect(page.locator('.set-panel').getByText('目标 8–12')).toBeVisible()
  await expect(page.getByText('计划 · 握距比肩宽一指')).toBeVisible()
  // The ⓘ beside the name opens the exercise's detail.
  await page.getByRole('button', { name: '杠铃卧推 的动作详情' }).click()
  const detail = page.getByRole('dialog')
  await expect(detail.getByRole('img', { name: /^肌肉示意图。主要：胸/ })).toBeVisible()
  await detail.getByRole('button', { name: '关闭' }).click()
  await expect(detail).toBeHidden()
  await expect(page.getByRole('button', { name: '完成第 3 组' })).toBeVisible()

  const firstWeight = page.getByRole('textbox', { name: '第 1 组重量' })
  await firstWeight.fill('60')
  await firstWeight.press('Enter')
  await expect(firstWeight).toHaveValue('60')
  await page.getByRole('main').getByRole('button', { name: '完成第 1 组' }).last().click()
  // Two sets are still to do, so the rest sheet opens; "start next set" ends the rest.
  await page
    .getByRole('dialog', { name: '组间休息' })
    .getByRole('button', { name: '开始下一组' })
    .click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByRole('button', { name: '取消完成第 1 组' })).toBeVisible()
  // The exercise was never done, so the next set takes the weight just entered.
  await expect(page.getByRole('textbox', { name: '第 2 组重量' })).toHaveValue('60')
  // A second set, since a day with less than half its sets done is offered again.
  await page.getByRole('main').getByRole('button', { name: '完成第 2 组' }).last().click()
  await page
    .getByRole('dialog', { name: '组间休息' })
    .getByRole('button', { name: '开始下一组' })
    .click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByRole('button', { name: '取消完成第 2 组' })).toBeVisible()
  await page.getByRole('button', { name: '结束训练' }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: '结束', exact: true }).click()
  await expect(page).toHaveURL(/\/workout\/summary\/?#/)
  await page.getByRole('link', { name: '完成', exact: true }).click()
  await expect(page).toHaveURL(/\/workout\/?$/)
  await expect(page.getByText('第 2/2 天 · 新计划')).toBeVisible()
})

// M7-30: with every set done nothing can be lost, so the dock's button does not
// ask. The header's button, which also offers to discard, still does.
test('the finish button of a plan day with every set done does not ask', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
  await putPlan(page, '推', ['00000000-0000-7000-8000-000000000001'], 1)
  await page.goto('/workout')
  await page.getByRole('button', { name: '开始「推」' }).click()
  await page.locator('.set-panel').getByRole('button', { name: '完成第 1 组' }).click()
  const prompt = page.locator('.dock-panel')
  await expect(prompt).toContainText('1 组全部完成')

  const header = page.getByRole('main').locator('header')
  await header.getByRole('button', { name: '结束训练' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('button', { name: '放弃这次训练' })).toBeVisible()
  await dialog.getByRole('button', { name: '关闭' }).click()
  await expect(dialog).toBeHidden()

  await prompt.getByRole('button', { name: '结束训练' }).click()
  await expect(page).toHaveURL(/\/workout\/summary\/?#.+$/)
})

test('a day is deleted from its menu, after a second tap', async ({ page }) => {
  await page.goto('/workout/plans')
  await page.getByRole('button', { name: '新建计划' }).click()
  await page.getByRole('button', { name: '加一天' }).click()
  await expect(page.getByRole('textbox', { name: '第 2 天的名称' })).toBeVisible()

  await page.getByRole('button', { name: '「第 2 天」的更多操作' }).click()
  const menu = page.getByRole('dialog', { name: '第 2 天' })
  await menu.getByRole('button', { name: '删除这一天' }).click()
  await expect(page.getByRole('textbox', { name: '第 2 天的名称' })).toBeVisible()
  await menu.getByRole('button', { name: '确认删除「第 2 天」' }).click()
  await expect(menu).toBeHidden()
  await expect(page.getByRole('textbox', { name: '第 2 天的名称' })).toHaveCount(0)
  await expect(page.getByRole('textbox', { name: '第 1 天的名称' })).toBeVisible()
})

test('a day is moved from its menu, and the workout follows the new order', async ({ page }) => {
  await page.goto('/workout/plans')
  await page.getByRole('button', { name: '新建计划' }).click()
  // A plan of one day has no order to change.
  await page.getByRole('button', { name: '「第 1 天」的更多操作' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('button', { name: '删除这一天' })).toBeVisible()
  await expect(dialog.getByRole('button', { name: '上移' })).toHaveCount(0)
  await dialog.getByRole('button', { name: '关闭' }).click()
  await expect(dialog).toBeHidden()

  for (const [n, name] of ['推', '拉', '腿'].entries()) {
    if (n > 0) await page.getByRole('button', { name: '加一天' }).click()
    const field = page.getByRole('textbox', { name: `第 ${String(n + 1)} 天的名称` })
    await field.fill(name)
    await field.press('Enter')
    await expect(page.getByRole('button', { name: `「${name}」的更多操作` })).toBeVisible()
  }

  await page.getByRole('button', { name: '「腿」的更多操作' }).click()
  await expect(dialog.getByText('推 / 拉 / 腿')).toBeVisible()
  await expect(dialog.getByRole('button', { name: '下移' })).toBeDisabled()
  await dialog.getByRole('button', { name: '上移' }).click()
  await expect(dialog.getByText('推 / 腿 / 拉')).toBeVisible()
  await dialog.getByRole('button', { name: '上移' }).click()
  await expect(dialog.getByText('腿 / 推 / 拉')).toBeVisible()
  await expect(dialog.getByRole('button', { name: '上移' })).toBeDisabled()
  await dialog.getByRole('button', { name: '关闭' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('textbox', { name: '第 1 天的名称' })).toHaveValue('腿')

  await page.locator('[data-back-link]').click()
  await page.locator('[data-back-link]').click()
  await expect(page.getByText('第 1/3 天 · 新计划')).toBeVisible()
  await page.getByRole('button', { name: '开始「腿」' }).click()
  await expect(page).toHaveURL(/\/workout\/session\/?$/)
})

test('an exercise is added to a plan day from its detail, and a workout saved as a day', async ({
  page,
}) => {
  await page.goto('/workout/plans')
  await page.getByRole('button', { name: '新建计划' }).click()
  await expect(page.getByRole('textbox', { name: '第 1 天的名称' })).toHaveValue('第 1 天')

  await page.goto('/workout/exercises')
  await page.getByRole('searchbox').fill('杠铃卧推')
  await page
    .getByRole('main')
    .getByRole('button', { name: /^杠铃卧推/ })
    .click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: '加入计划' }).click()
  await dialog.getByRole('button', { name: /^第 1 天\s*新计划/ }).click()
  await expect(dialog.getByRole('button', { name: /已加入/ })).toBeDisabled()
  await dialog.getByRole('button', { name: '关闭' }).click()
  await expect(dialog).toBeHidden()

  // An empty workout with one done set, finished and saved as the plan's day 2.
  await page.goto('/workout')
  await page.getByRole('button', { name: '空白训练' }).click()
  await expect(page).toHaveURL(/\/workout\/session\/?$/)
  await page.getByRole('button', { name: '添加动作' }).click()
  await page.getByRole('searchbox').fill('杠铃深蹲')
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^杠铃深蹲/ })
    .click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await keepSets(page, 1)
  await page.getByRole('main').getByRole('button', { name: '完成第 1 组' }).last().click()
  await expect(page.getByRole('button', { name: '取消完成第 1 组' })).toBeVisible()
  await page.getByRole('button', { name: '结束训练' }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: '结束，并存成计划的新一天' }).click()
  await expect(page).toHaveURL(/\/workout\/summary\/?#/)
  await page.locator('[data-back-link]').click()
  await expect(page).toHaveURL(/\/workout\/?$/)

  await page.getByRole('link', { name: /^训练计划/ }).click()
  // The row just tapped names the plan too, until the list has opened.
  await expect(page).toHaveURL(/\/workout\/plans\/?$/)
  await page.getByRole('link', { name: /新计划/ }).click()
  await expect(page.getByRole('textbox', { name: '第 2 天的名称' })).toHaveValue('第 2 天')
  await expect(page.getByRole('button', { name: /^杠铃卧推 3 组/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /^杠铃深蹲 1 组 · 8 次/ })).toBeVisible()
})

// The prerendered page shows its content before React has attached its event
// handlers; a tap in that window was lost and the editor never opened.
test('"新建计划" opens the editor even when tapped as soon as it shows', async ({ page }) => {
  await delayScripts(page)
  await page.goto('/workout/plans', { waitUntil: 'commit' })
  await page.getByRole('button', { name: '新建计划' }).click()
  await expect(page.getByRole('textbox', { name: '第 1 天的名称' })).toHaveValue('第 1 天')
})

test('a superset linked in the plan carries into its workout', async ({ page }) => {
  await page.goto('/workout/plans')
  await page.getByRole('button', { name: '新建计划' }).click()
  // One visit to the list adds both, a tap each (M7-94).
  await page.getByRole('button', { name: '添加动作' }).click()
  const picker = page.getByRole('dialog', { name: '添加到「第 1 天」' })
  const side = (label: string) => picker.getByRole('button', { name: label, exact: true })
  const search = page.getByRole('searchbox')
  await search.fill('杠铃卧推')
  await side('加入杠铃卧推').click()
  await expect(side('去掉杠铃卧推')).toBeVisible()
  await search.fill('杠铃深蹲')
  await side('加入杠铃深蹲').click()
  await expect(side('完成 · 加了 2 个动作')).toBeVisible()
  // The tick takes an exercise out again.
  await side('去掉杠铃深蹲').click()
  await expect(side('完成 · 加了 1 个动作')).toBeVisible()
  await side('加入杠铃深蹲').click()
  await side('完成 · 加了 2 个动作').click()
  await expect(picker).toBeHidden()
  // Squat moves above bench press, then joins it as a superset.
  await page.getByRole('button', { name: /^杠铃深蹲 3 组/ }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: '上移' }).click()
  // Each write shows in the sheet once read back from the database (L-024).
  await expect(dialog.getByRole('button', { name: '上移' })).toBeDisabled()
  await dialog.getByRole('button', { name: '和「杠铃卧推」组成超级组' }).click()
  // Joining opens the superset's own rounds and rest, starting from the longer
  // rest of the two (the bench press's 3:00).
  await expect(dialog.getByRole('heading', { name: '超级组 A' })).toBeVisible()
  await expect(
    dialog.getByText('一轮 = 杠铃深蹲 → 杠铃卧推 各做一组', { exact: false }),
  ).toBeVisible()
  await expect(dialog.locator('output')).toHaveText('3:00')
  await dialog.getByRole('button', { name: '轮数加一' }).click()
  await dialog.getByRole('button', { name: '休息减 15 秒' }).click()
  await expect(dialog.locator('output')).toHaveText('2:45')
  await dialog.getByRole('button', { name: '关闭' }).click()
  await expect(dialog).toBeHidden()
  const block = page.getByRole('region', { name: '超级组 A · 轮流做' })
  await expect(block.getByRole('button', { name: /4 轮 · 休息 2:45/ })).toBeVisible()
  // A member keeps only its own rep range; its sets and rest are the superset's.
  await block.getByRole('button', { name: /^A1 杠铃深蹲/ }).click()
  await expect(dialog.getByRole('button', { name: '组数加一' })).toBeHidden()
  await dialog.getByRole('button', { name: /轮数和休息由超级组 A 设定/ }).click()
  await expect(dialog.getByRole('heading', { name: '超级组 A' })).toBeVisible()
  await dialog.getByRole('button', { name: '关闭' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('button', { name: /^A2 杠铃卧推/ })).not.toContainText('休息')

  await page.locator('[data-back-link]').click()
  await page.locator('[data-back-link]').click()
  await page.getByRole('button', { name: '开始「第 1 天」' }).click()
  await expect(page).toHaveURL(/\/workout\/session\/?$/)
  await expect(page.locator('.set-panel')).toContainText('A1 · 杠铃深蹲 · 组 1')
  await expect(page.getByRole('region', { name: '超级组 A · 轮流做' })).toBeVisible()
})

test('an exercise missing from the library is created from the picker and added to the day', async ({
  page,
}) => {
  await page.goto('/workout/plans')
  await page.getByRole('button', { name: '新建计划' }).click()
  await page.getByRole('button', { name: '添加动作' }).click()
  const dialog = page.getByRole('dialog')
  // Not a built-in exercise (L-036).
  await page.getByRole('searchbox').fill('地雷管划船')
  await dialog.getByRole('button', { name: '新建“地雷管划船”' }).click()

  // The form is named after the search; back keeps the search.
  await expect(dialog.getByRole('textbox', { name: '中文名称' })).toHaveValue('地雷管划船')
  await dialog.getByRole('button', { name: '返回动作列表' }).click()
  await expect(page.getByRole('searchbox')).toHaveValue('地雷管划船')
  await dialog.getByRole('button', { name: '新建“地雷管划船”' }).click()
  await dialog.getByRole('button', { name: '背', exact: true }).click()
  await dialog.getByRole('button', { name: '保存' }).click()
  await dialog.getByRole('button', { name: '完成 · 加了 1 个动作' }).click()
  await expect(dialog).toBeHidden()
  // Shown once read back from the database (L-024).
  await expect(page.getByRole('main').getByText('地雷管划船')).toBeVisible()
  await page.goto('/workout/exercises')
  await expect(page.getByRole('main').getByRole('button', { name: /^地雷管划船/ })).toBeVisible()
})

test('a cardio exercise in a plan is one set with no reps or rest', async ({ page }) => {
  await page.goto('/workout/plans')
  await page.getByRole('button', { name: '新建计划' }).click()
  await page.getByRole('button', { name: '添加动作' }).click()
  await page.getByRole('searchbox').fill('爬楼机')
  await page.getByRole('dialog').getByRole('button', { name: '加入爬楼机', exact: true }).click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^完成 · 加了 1/ })
    .click()
  await expect(page.getByRole('dialog')).toBeHidden()
  const row = page.getByRole('button', { name: /^爬楼机/ })
  await expect(row).toContainText('1 组')
  await expect(row).not.toContainText('次')
  await expect(row).not.toContainText('休息')
  await row.click()
  const sheet = page.getByRole('dialog')
  await expect(sheet.getByText('组数')).toBeVisible()
  await expect(sheet.getByText('最少次数')).toBeHidden()
  await expect(sheet.getByText('组间休息')).toBeHidden()
  await sheet.getByRole('button', { name: '关闭' }).click()

  await page.locator('[data-back-link]').click()
  await page.locator('[data-back-link]').click()
  await page.getByRole('button', { name: /^开始「/ }).click()
  await expect(page).toHaveURL(/\/workout\/session\/?$/)
  await expect(page.getByRole('textbox', { name: '第 1 组时间' })).toHaveValue('20:00')
  await expect(page.getByRole('button', { name: '组 2', exact: true })).toHaveCount(0)
})
