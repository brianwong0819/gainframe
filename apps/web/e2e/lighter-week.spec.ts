import { expect, type Page, test } from '@playwright/test'

import { DAY_MS, earlierToday, put, putPlan, uuidv7 } from './seed'

// ROADMAP M9-15: a lighter week can be started from the Workout tab without a
// stalled lift that advises one. The week itself is covered by
// `lighter-weeks.test.ts` and `plateau.spec.ts`.
test.use({ locale: 'zh-CN' })

const BENCH = '00000000-0000-7000-8000-000000000001'

// One finished workout of one set, `daysAgo` days ago: too little to judge.
async function seedWorkout(page: Page, daysAgo: number) {
  const at = earlierToday() - daysAgo * DAY_MS
  const instant = new Date(at).toISOString()
  const row = { userId: null, deletedAt: null, createdAt: instant, updatedAt: instant }
  const workoutId = uuidv7(at)
  const slotId = uuidv7(at + 1)
  await put(page, {
    workouts: [
      {
        ...row,
        id: workoutId,
        startedAt: instant,
        endedAt: instant,
        planDayId: null,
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
        exerciseId: BENCH,
        position: 0,
        supersetGroup: null,
        note: null,
        repsMin: 8,
        repsMax: 12,
        restS: null,
        planNote: null,
      },
    ],
    workoutSets: [
      {
        ...row,
        id: uuidv7(at + 2),
        workoutExerciseId: slotId,
        workoutId,
        exerciseId: BENCH,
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

const openWorkoutTab = async (page: Page) => {
  await page.getByRole('link', { name: '训练', exact: true }).click()
  await expect(page.getByRole('heading', { name: '训练', level: 1 })).toBeVisible()
}

test('a lighter week starts from the Workout tab, halves the sets and can be cancelled', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
  await seedWorkout(page, 3)
  await putPlan(page, '推', [BENCH], 4)
  await page.reload()
  await openWorkoutTab(page)

  const row = page.getByRole('button', { name: /^练轻一周/ })
  await expect(row).toContainText('7 天只做一半组数')
  await row.click()
  const sheet = page.getByRole('dialog', { name: '练轻一周' })
  await expect(sheet.getByText('每个动作做一半的组数，重量不变')).toBeVisible()
  await expect(sheet.getByText(/之后自动恢复原计划/)).toBeVisible()
  await sheet.getByRole('button', { name: '开始轻松周' }).click()
  await expect(sheet).toBeHidden()

  // The card takes the row's place, where the tap can be seen to have worked.
  await expect(page.getByRole('heading', { name: '轻松周' })).toBeInViewport()
  await expect(row).toHaveCount(0)
  await expect(page.getByText(/^轻松周 · 约/)).toBeVisible()

  // Taken back, the plan is whole again and the row returns.
  await page.getByRole('button', { name: '提前结束' }).click()
  await page.getByRole('button', { name: '确定结束？' }).click()
  await expect(page.getByRole('heading', { name: '轻松周' })).toHaveCount(0)
  await expect(page.getByText(/^轻松周 · 约/)).toHaveCount(0)

  await row.click()
  await sheet.getByRole('button', { name: '开始轻松周' }).click()
  await expect(sheet).toBeHidden()
  await page.getByRole('button', { name: '开始「推」' }).click()
  await expect(page.getByRole('button', { name: '完成第 2 组', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: '完成第 3 组', exact: true })).toHaveCount(0)
})

test('after a workout today the week is announced from tomorrow', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
  await seedWorkout(page, 0)
  await page.reload()
  await openWorkoutTab(page)
  await page.getByRole('button', { name: /^练轻一周/ }).click()
  await expect(page.getByRole('dialog').getByText(/^今天已经练过，从明天开始/)).toBeVisible()
})

test('a page left open past midnight names the days from the new day', async ({ page }) => {
  const evening = new Date(new Date().setHours(23, 0, 0, 0))
  await page.clock.install({ time: evening })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
  await seedWorkout(page, 3)
  await page.reload()
  await openWorkoutTab(page)
  const row = page.getByRole('button', { name: /^练轻一周/ })
  await expect(row).toBeVisible()
  await page.clock.setSystemTime(new Date(evening.getTime() + 2 * 60 * 60 * 1000))
  await row.click()
  const last = new Date(evening.getTime() + 7 * DAY_MS)
  const day = `${(last.getMonth() + 1).toString()}月${last.getDate().toString()}日`
  await expect(page.getByRole('dialog').getByText(new RegExp(`^练到 ${day}`))).toBeVisible()
})

test('without a finished workout there is no lighter week to start', async ({ page }) => {
  await page.goto('/workout')
  await expect(page.getByRole('link', { name: /^动作库/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /^练轻一周/ })).toHaveCount(0)
})
