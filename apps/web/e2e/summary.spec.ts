import { expect, type Page, test } from '@playwright/test'

import { keepSets } from './complete-set'
import { seedTwoDayPlan, train } from './two-day-plan'

// Finishing a workout opens its summary: duration, volume, sets and records
// (ROADMAP M1-08). The test runs in Chinese, the language the export renders.
test.use({ locale: 'zh-CN' })

// One workout of bench press with a single set of `weight` × 5, finished.
async function benchWorkout(page: Page, weight: string) {
  await page.goto('/workout')
  await page.getByRole('button', { name: '开始训练' }).click()
  await page.getByRole('button', { name: '添加动作' }).click()
  await page.getByRole('searchbox').fill('杠铃卧推')
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^杠铃卧推/ })
    .click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await keepSets(page, 1)
  const field = page.getByRole('textbox', { name: '第 1 组重量' })
  await field.fill(weight)
  await field.press('Enter')
  await expect(field).toHaveValue(weight)
  const reps = page.getByRole('textbox', { name: '第 1 组次数' })
  await reps.fill('5')
  await reps.press('Enter')
  await expect(reps).toHaveValue('5')
  await page.getByRole('main').getByRole('button', { name: '完成第 1 组' }).last().click()
  await expect(page.getByRole('button', { name: '取消完成第 1 组' })).toBeVisible()
  await page.getByRole('button', { name: '结束训练' }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: '结束', exact: true }).click()
  await expect(page).toHaveURL(/\/workout\/summary\/?#/)
}

test('the summary totals the workout and lists a new record', async ({ page }) => {
  await benchWorkout(page, '80')
  await expect(page.getByRole('heading', { name: '训练完成' })).toBeVisible()
  // The first workout of an exercise sets no record.
  await expect(page.getByRole('definition').nth(3)).toHaveText('0')
  // It is the first workout: a milestone line opens "Since day one" (M7-10).
  await expect(page.getByRole('link', { name: /^这次达成的里程碑：第一次训练/ })).toBeVisible()

  await benchWorkout(page, '85')
  const figures = page.getByRole('definition')
  await expect(figures.nth(0)).toHaveText('425 kg')
  await expect(figures.nth(2)).toHaveText('1')
  await expect(figures.nth(3)).toHaveText('1')
  const exercise = page.getByRole('listitem').filter({ hasText: '杠铃卧推' })
  await expect(exercise).toContainText('新纪录')
  await expect(exercise).toContainText('85 kg × 5')
  await expect(exercise).toContainText('估算 1RM 99.2 kg')
  await expect(page.getByRole('link', { name: /^这次达成的里程碑/ })).toHaveCount(0)

  await page.getByRole('link', { name: '完成', exact: true }).click()
  await expect(page).toHaveURL(/\/workout\/?$/)
  await expect(page.getByRole('button', { name: '开始训练' })).toBeVisible()
})

test('a plan day done again is compared with its last time, and more reps alone are no record', async ({
  page,
}) => {
  await page.goto('/workout/plans')
  await page.getByRole('button', { name: '新建计划' }).click()
  const day = page.getByRole('textbox', { name: '第 1 天的名称' })
  await day.fill('推')
  await day.press('Enter')
  await page.getByRole('button', { name: '添加动作' }).click()
  await page.getByRole('searchbox').fill('杠铃卧推')
  await page.getByRole('dialog').getByRole('button', { name: '加入杠铃卧推', exact: true }).click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^完成 · 加了 1/ })
    .click()
  await expect(page.getByRole('dialog')).toBeHidden()
  // Two sets, so that one of them is not a workout cut short.
  await page.getByRole('button', { name: /^杠铃卧推 3 组/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: '组数减一' }).click()
  await page.getByRole('dialog').getByRole('button', { name: '关闭' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByRole('main').getByText('2 组 · 8–12 次')).toBeVisible()

  // The first set of the day at `weight` × `count`; 8 is the low end of the plan's range.
  const pushDay = async (weight: string, count = '8') => {
    await page.goto('/workout')
    await page.getByRole('button', { name: '开始「推」' }).click()
    const field = page.getByRole('textbox', { name: '第 1 组重量' })
    await field.fill(weight)
    await field.press('Enter')
    await expect(field).toHaveValue(weight)
    const reps = page.getByRole('textbox', { name: '第 1 组次数' })
    await reps.fill(count)
    await reps.press('Enter')
    await expect(reps).toHaveValue(count)
    await page.getByRole('main').getByRole('button', { name: '完成第 1 组' }).last().click()
    await page
      .getByRole('dialog', { name: '组间休息' })
      .getByRole('button', { name: '开始下一组' })
      .click()
    await expect(page.getByRole('dialog')).toBeHidden()
    await page.getByRole('button', { name: '结束训练' }).first().click()
    await page.getByRole('dialog').getByRole('button', { name: '结束', exact: true }).click()
    await expect(page).toHaveURL(/\/workout\/summary\/?#/)
  }

  await pushDay('80')
  const volume = page.getByRole('definition').first()
  // The day's first time has nothing to compare with.
  await expect(volume).toHaveText('640 kg')

  await pushDay('100')
  await expect(volume).toHaveText('800 kg+25% 比上次「推」')
  await expect(page.getByRole('listitem').filter({ hasText: '杠铃卧推' })).toContainText(
    '最重一组比上次 +20 kg',
  )

  // Fifteen reps give no estimated 1RM: the line says more reps, without a tag.
  await pushDay('100', '15')
  const bench = page.getByRole('listitem').filter({ hasText: '杠铃卧推' })
  await expect(bench).toContainText('比上次多 7 次')
  await expect(bench).not.toContainText('新纪录')
})

test('a finished exercise with a record says so in its folded row', async ({ page }) => {
  await seedTwoDayPlan(page)
  // Ended after one of six sets, so the same day comes again (M1-25).
  await train(page, 1)
  await page.goto('/workout')
  await page.getByRole('button', { name: '开始「推」' }).click()
  const weight = page.getByRole('textbox', { name: '第 1 组重量' })
  await weight.fill('70')
  await weight.press('Enter')
  await expect(weight).toHaveValue('70')
  const folded = page.getByRole('button', { expanded: false }).filter({ hasText: '杠铃卧推' })
  for (const n of ['1', '2', '3']) {
    await expect(folded).toHaveCount(0)
    await page
      .getByRole('main')
      .getByRole('button', { name: `完成第 ${n} 组` })
      .last()
      .click()
    await page.getByRole('dialog').getByRole('button', { name: '开始下一组' }).click()
    await expect(page.getByRole('dialog')).toBeHidden()
  }
  await expect(folded).toContainText('新纪录')
})

test.describe('with motion', () => {
  // The suite runs with Reduce Motion, which opens the rest sheet at once.
  test.use({ reducedMotion: 'no-preference' })

  test('a record is named in its row, and nothing is drawn over the page', async ({ page }) => {
    await benchWorkout(page, '80')
    await page.getByRole('link', { name: '完成', exact: true }).click()
    await page.getByRole('button', { name: '开始训练' }).click()
    await page.getByRole('button', { name: '添加动作' }).click()
    await page.getByRole('searchbox').fill('杠铃卧推')
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /^杠铃卧推/ })
      .click()
    await expect(page.getByRole('dialog')).toBeHidden()
    await page.getByRole('button', { name: '加一组' }).click()
    await expect(page.getByRole('button', { name: '组 2', exact: true })).toBeVisible()

    // Last time's 80 × 5 again: no record, and the rest sheet.
    await page.getByRole('main').getByRole('button', { name: '完成第 1 组' }).last().click()
    await page
      .getByRole('dialog', { name: '组间休息' })
      .getByRole('button', { name: '开始下一组' })
      .click()
    await expect(page.getByRole('dialog')).toBeHidden()
    await expect(page.getByRole('button', { name: '组 1', exact: true })).not.toContainText(
      '新纪录',
    )

    // 85 × 5 beats it, and its row says so.
    const weight = page.getByRole('textbox', { name: '第 2 组重量' })
    await weight.fill('85')
    await weight.press('Enter')
    await expect(weight).toHaveValue('85')
    await page.getByRole('main').getByRole('button', { name: '完成第 2 组' }).last().click()
    await expect(page.locator('canvas')).toHaveCount(0)
    await expect(page.getByRole('button', { name: '组 2', exact: true })).toContainText('新纪录')
  })
})
