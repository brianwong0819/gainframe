import { expect, type Page, test } from '@playwright/test'

import { earlierToday, put, uuidv7 } from './seed'

// M7-09 "Since day one": the card on Progress opens the page; with the sample
// data every section shows; with one workout and nothing else each section
// says what will appear instead; before any workout the page sends the user
// to train. The fun-fact card (M7-10) changes its fact on "换一个" and says
// what brings more when none holds yet.
test.use({ locale: 'zh-CN' })

const BENCH = '00000000-0000-7000-8000-000000000001'

// One finished bench press workout earlier today, with no weigh-in and no meal.
async function seedOneWorkout(page: Page) {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
  const at = new Date(earlierToday())
  const started = at.toISOString()
  const ended = new Date(at.getTime() + 40 * 60 * 1000).toISOString()
  const row = { userId: null, deletedAt: null, createdAt: started, updatedAt: ended }
  const workoutId = uuidv7(at.getTime())
  const slotId = uuidv7(at.getTime() + 1)
  await put(page, {
    workouts: [
      {
        ...row,
        id: workoutId,
        startedAt: started,
        endedAt: ended,
        planDayId: null,
        localDate: at.toLocaleDateString('en-CA'),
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
        repsMin: null,
        repsMax: null,
        restS: null,
        planNote: null,
      },
    ],
    workoutSets: [
      {
        ...row,
        id: uuidv7(at.getTime() + 2),
        workoutExerciseId: slotId,
        workoutId,
        exerciseId: BENCH,
        position: 0,
        kind: 'working',
        weightKg: 40,
        reps: 8,
        rpe: null,
        durationS: null,
        distanceM: null,
        level: null,
        energyKcal: null,
        avgHeartRateBpm: null,
        inclinePct: null,
        floors: null,
        completedAt: new Date(at.getTime() + 5 * 60 * 1000).toISOString(),
      },
    ],
  })
}

test('the sample opens from the Progress card with every section', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '看示例数据' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
  await page.goto('/progress')
  await page.getByRole('link', { name: '打开从第一天起' }).click()
  await expect(page).toHaveURL(/\/progress\/journey$/)

  await expect(page.getByRole('heading', { name: '从第一天起', level: 1 })).toBeVisible()
  await expect(page.getByText(/^第 \d+ 天$/)).toBeAttached()
  await expect(page.getByRole('heading', { name: '体重 · 7 日平均，比第一天' })).toBeVisible()
  await expect(page.getByRole('table', { name: '第一周和最近 7 天' })).toBeVisible()
  await expect(page.getByRole('link', { name: /^杠铃卧推：从/ })).toBeVisible()

  // "换个说法" shows a fact and "换一个" shows a different one.
  const funFact = page.getByTestId('fun-fact-title')
  await expect(page.getByRole('heading', { name: '换个说法' })).toBeVisible()
  const first = await funFact.textContent()
  await page.getByRole('button', { name: '换一个' }).click()
  await expect(funFact).not.toHaveText(first ?? '')
  await page.getByRole('button', { name: /^全部里程碑/ }).click()
  await expect(page.getByText('第一次训练', { exact: true })).toBeVisible()

  const grid = page.getByRole('img', { name: /每天有没有训练/ })
  await expect(grid).toBeVisible()
  await page.getByRole('button', { name: '蛋白达标' }).click()
  await expect(page.getByRole('img', { name: /蛋白质有没有达标/ })).toBeVisible()
})

test('one workout without weigh-ins or meals says what each section needs', async ({ page }) => {
  await seedOneWorkout(page)
  await page.goto('/progress/journey')
  await expect(page.getByText('第 1 天', { exact: true })).toBeAttached()
  await expect(page.getByText(/^还没称过体重/)).toBeVisible()
  await expect(page.getByText(/^第 14 天起/)).toBeVisible()
  await expect(page.getByText(/^同一个动作练两次/)).toBeVisible()
  await expect(page.getByText(/^设好每天的蛋白质目标/)).toBeVisible()
  await expect(page.getByText(/^练得越久、记得越多/)).toBeVisible()
  await expect(page.getByRole('heading', { name: '下一个' })).toBeVisible()
})

test('before the first workout the page sends the user to train', async ({ page }) => {
  await page.goto('/progress/journey')
  await expect(page.getByText(/^还没有完成的训练。练完第一次/)).toBeVisible()
  await expect(page.getByRole('link', { name: '去训练' })).toBeVisible()
  await page.goto('/progress')
  await expect(page.getByRole('heading', { name: '体重', exact: false }).first()).toBeVisible()
  await expect(page.getByRole('link', { name: '打开从第一天起' })).toHaveCount(0)
})
