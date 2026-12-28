import { expect, type Page, test } from '@playwright/test'

import { keepSets } from './complete-set'
import { earlierToday, put, uuidv7 } from './seed.ts'

// Finished workouts are listed in history and open to their summary (ROADMAP
// M1-10). The test runs in Chinese, the language the export renders.
test.use({ locale: 'zh-CN' })

// Finishes a workout of bench press with one 80 kg × 5 set per entry of
// `sets`, then returns to the Workout tab.
async function finishBench(page: Page, sets: number) {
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
  for (let n = 1; n <= sets; n += 1) {
    if (n > 1) {
      await page.getByRole('button', { name: '加一组' }).click()
      await page.getByRole('button', { name: `组 ${String(n)}`, exact: true }).click()
    }
    const weight = page.getByRole('textbox', { name: `第 ${String(n)} 组重量` })
    await weight.fill('80')
    await weight.press('Enter')
    await expect(weight).toHaveValue('80')
    const reps = page.getByRole('textbox', { name: `第 ${String(n)} 组次数` })
    await reps.fill('5')
    await reps.press('Enter')
    await expect(reps).toHaveValue('5')
    await page
      .getByRole('main')
      .getByRole('button', { name: `完成第 ${String(n)} 组` })
      .last()
      .click()
    await expect(page.getByRole('button', { name: `取消完成第 ${String(n)} 组` })).toBeVisible()
    const rest = page.getByRole('dialog', { name: '组间休息' })
    if (await rest.isVisible()) {
      await rest.getByRole('button', { name: '开始下一组' }).click()
      await expect(rest).toBeHidden()
    }
  }
  await page.getByRole('button', { name: '结束训练' }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: '结束', exact: true }).click()
  await expect(page).toHaveURL(/\/workout\/summary\/?#/)
  await page.getByRole('link', { name: '完成', exact: true }).click()
  await expect(page).toHaveURL(/\/workout\/?$/)
}

test('a finished workout is listed in history and opens to its summary', async ({ page }) => {
  await page.goto('/workout')
  await expect(page.getByRole('link', { name: /训练历史/ })).toContainText('还没有完成的训练')
  await finishBench(page, 1)

  await page.getByRole('link', { name: /训练历史/ }).click()
  await expect(page).toHaveURL(/\/workout\/history\/?$/)
  const card = page.getByRole('main').getByRole('listitem')
  await expect(card).toHaveCount(1)
  await expect(card).toContainText('自由训练')
  await expect(card).toContainText('胸')
  await expect(card).toContainText('不到 1 分钟 · 1 组 · 400 kg')
  // The month's heading adds its workouts up.
  await expect(page.getByRole('main')).toContainText('1 次 · 1 组 · 400 kg')

  await card.getByRole('link').click()
  await expect(page).toHaveURL(/\/workout\/past\/?#/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('自由训练')
  await expect(page.getByRole('definition').nth(2)).toHaveText('1')
  await expect(page.getByRole('listitem').filter({ hasText: '杠铃卧推' })).toContainText(
    '最重 80 kg × 5',
  )

  await page.locator('[data-back-link]').click()
  await expect(page).toHaveURL(/\/workout\/history\/?$/)
})

test('a past set can be edited and deleted by taps, and the workout deleted', async ({ page }) => {
  await finishBench(page, 2)
  await page.getByRole('link', { name: /训练历史/ }).click()
  await page.getByRole('main').getByRole('listitem').getByRole('link').click()
  const figures = page.getByRole('definition')
  await expect(figures.nth(0)).toHaveText('800 kg')

  // Edit: 6 reps on set 1. The sheet saves every change.
  await page.getByRole('button', { name: '编辑第 1 组：80 kg × 5' }).click()
  const sheet = page.getByRole('dialog', { name: '第 1 组 · 杠铃卧推' })
  const reps = sheet.getByRole('textbox', { name: '第 1 组次数' })
  await reps.fill('6')
  await reps.press('Enter')
  await expect(reps).toHaveValue('6')
  await sheet.getByRole('button', { name: '关闭' }).click()
  await expect(sheet).toBeHidden()
  await expect(figures.nth(0)).toHaveText('880 kg')

  // Set 2 stands beside set 1, a full tap target; its sheet deletes it.
  const row = page.getByRole('button', { name: '编辑第 2 组：80 kg × 5' })
  await expect(row).toContainText('80×5')
  const [first, second] = await page
    .getByRole('button', { name: /^编辑第 \d 组/ })
    .evaluateAll((buttons) =>
      buttons.map((button) => {
        const { top, left, width, height } = button.getBoundingClientRect()
        return { top, left, width, height }
      }),
    )
  expect(second?.top).toBe(first?.top)
  expect(second?.left).toBeGreaterThan(first?.left ?? Infinity)
  expect(Math.min(second?.width ?? 0, second?.height ?? 0)).toBeGreaterThanOrEqual(44)
  await row.click()
  await page
    .getByRole('dialog', { name: '第 2 组 · 杠铃卧推' })
    .getByRole('button', { name: '从这次训练删除这一组' })
    .click()
  await expect(row).toBeHidden()
  await expect(figures.nth(0)).toHaveText('480 kg')
  await expect(figures.nth(2)).toHaveText('1')

  // Delete the workout: the first tap asks, the second deletes.
  await page.getByRole('button', { name: '删除这次训练' }).click()
  await page.getByRole('button', { name: '确认删除（连同 1 组记录）' }).click()
  await expect(page).toHaveURL(/\/workout\/history\/?$/)
  await expect(page.getByText('还没有完成的训练。')).toBeVisible()
})

test('cards name the plan only once the list holds more than one', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '看示例数据' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
  await page.goto('/workout/history')
  const cards = page.getByRole('main').getByRole('listitem')
  await expect(cards.first()).toContainText('全身')
  await expect(cards.filter({ hasText: '新手全身 A/B' })).toHaveCount(0)

  await putWorkoutOfAnotherPlan(page)
  await page.reload()
  await expect(cards.filter({ hasText: '上肢日' })).toContainText('上下肢分化')
  await expect(cards.filter({ hasText: '新手全身 A/B' })).not.toHaveCount(0)
})

// A finished workout of one set that followed the day "上肢日" of a second plan.
async function putWorkoutOfAnotherPlan(page: Page) {
  const at = earlierToday()
  const instant = new Date(at).toISOString()
  const row = { userId: null, deletedAt: null, createdAt: instant, updatedAt: instant }
  const planId = uuidv7(at)
  const planDayId = uuidv7(at + 1)
  const workoutId = uuidv7(at + 2)
  const slotId = uuidv7(at + 3)
  const exerciseId = '00000000-0000-7000-8000-000000000001'
  await put(page, {
    plans: [{ ...row, id: planId, name: '上下肢分化', activatedAt: null }],
    planDays: [{ ...row, id: planDayId, planId, name: '上肢日', position: 0 }],
    workouts: [
      {
        ...row,
        id: workoutId,
        startedAt: instant,
        endedAt: new Date(at + 60_000).toISOString(),
        planDayId,
        localDate: new Date(at).toLocaleDateString('en-CA'),
        note: null,
        restStartedAt: null,
        restEndsAt: null,
      },
    ],
    workoutExercises: [
      {
        ...row,
        id: slotId,
        workoutId,
        exerciseId,
        position: 0,
        supersetGroup: null,
        note: null,
        repsMin: null,
        repsMax: null,
        restS: null,
        planNote: null,
      },
    ],
    workoutSets: [
      {
        ...row,
        id: uuidv7(at + 4),
        workoutExerciseId: slotId,
        workoutId,
        exerciseId,
        position: 0,
        kind: 'working',
        weightKg: 60,
        reps: 8,
        rpe: null,
        durationS: null,
        distanceM: null,
        level: null,
        energyKcal: null,
        avgHeartRateBpm: null,
        inclinePct: null,
        floors: null,
        completedAt: instant,
      },
    ],
  })
}
