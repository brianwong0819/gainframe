import { expect, type Locator, type Page, test } from '@playwright/test'

import { dataLoaded, trackReads } from './loaded.ts'
import { DAY_MS, earlierToday, put, uuidv7 } from './seed.ts'

// A new user's first day (ROADMAP M7-42): from an empty device to the first set
// of a beginner's plan and to the first food, without typing.
test.use({ locale: 'zh-CN' })

const BENCH = '00000000-0000-7000-8000-000000000001'

function tapCounter() {
  let taps = 0
  return {
    tap: async (target: Locator) => {
      await target.click()
      taps += 1
    },
    taps: () => taps,
  }
}

test('Today leads to the first set of a beginner plan in five taps', async ({ page }) => {
  const { tap, taps } = tapCounter()
  await page.goto('/')
  await tap(page.getByRole('link', { name: /^先选一个训练计划/ }))
  await tap(page.getByRole('button', { name: /^新手全身 A\/B/ }))
  await tap(page.getByRole('dialog').getByRole('button', { name: '用这个计划' }))
  await expect(page).toHaveURL(/\/workout\/?$/)
  await tap(page.getByRole('button', { name: '开始「全身 A」' }))
  await expect(page).toHaveURL(/\/workout\/session\/?$/)
  await tap(page.locator('.set-panel').getByRole('button', { name: '完成第 1 组' }))
  await expect(page.getByRole('button', { name: '取消完成第 1 组' })).toBeVisible()
  expect(taps()).toBe(5)
})

test('a lift never done before starts at the empty bar, others ask for a weight', async ({
  page,
}) => {
  await page.goto('/workout/templates')
  await page.getByRole('button', { name: /^新手全身 A\/B/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: '用这个计划' }).click()
  await page.getByRole('button', { name: '开始「全身 A」' }).click()
  const panel = page.locator('.set-panel')
  await expect(panel.getByRole('button', { name: '完成第 1 组' })).toHaveText('完成 · 20 kg × 6')
  await expect(panel.getByText('空杆')).toBeVisible()

  await page.getByRole('button', { name: /^坐姿绳索划船 ?第一次做 · 8 次/ }).click()
  await panel.getByRole('button', { name: '填重量' }).click()
  await expect(panel.getByLabel('第 1 组重量')).toBeFocused()
  await page.keyboard.type('35')
  await page.keyboard.press('Enter')
  await expect(panel.getByRole('button', { name: '完成第 1 组' })).toHaveText('完成 · 35 kg × 8')

  // A sled or a bar without plates: the second tap takes 0.
  await page.getByRole('button', { name: /^俯卧腿弯举/ }).click()
  await panel.getByRole('button', { name: '填重量' }).click()
  await page.keyboard.press('Enter')
  await panel.getByRole('button', { name: '完成第 1 组' }).click()
  await expect(page.getByRole('button', { name: '取消完成第 1 组' })).toBeVisible()
})

test('the empty workout is still one tap from an empty Today', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '空白训练' }).click()
  await expect(page).toHaveURL(/\/workout\/session\/?$/)
})

test('someone who trains without a plan keeps the empty workout first', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('link', { name: /^先选一个训练计划/ })).toBeVisible()
  await seedPastWorkout(page)
  await page.reload()
  await expect(page.getByRole('button', { name: '开始训练' })).toBeVisible()
  await expect(page.getByRole('link', { name: /^先选一个训练计划/ })).toHaveCount(0)
})

test('a first food is logged from the Food tab in three taps', async ({ page }) => {
  const { tap, taps } = tapCounter()
  await page.goto('/food')
  await tap(page.getByRole('link', { name: '手动添加' }))
  const starters = page.getByRole('heading', { name: '常见食物' })
  await expect(starters).toBeVisible()
  const more = page.getByRole('main').getByRole('button', { name: /^加一份/ })
  await expect(more).toHaveCount(6)
  await tap(more.first())
  await tap(page.getByRole('button', { name: /^记入.* · 1 项 · \d+ g$/ }))
  await expect(page).toHaveURL(/\/food\/?$/)
  await expect(page.getByText('今天还没有记录饮食。')).toBeHidden()
  expect(taps()).toBe(3)

  // The user's own food takes the place of the list.
  await page.getByRole('link', { name: '手动添加' }).click()
  await expect(page.getByRole('heading', { name: '常吃' })).toBeVisible()
  await expect(starters).toHaveCount(0)
})

test('the everyday foods follow the meal, and a chosen one stays', async ({ page }) => {
  await trackReads(page)
  await page.goto('/food/add')
  await dataLoaded(page)
  await page.getByRole('button', { name: '早餐', exact: true }).click()
  const bread = page.getByRole('button', { name: '加一份全麦面包' })
  await bread.click()
  await expect(page.getByRole('button', { name: '减一份全麦面包' })).toBeVisible()
  // The tap does not move the row to the list of foods picked from a search.
  await expect(page.getByRole('heading', { name: '食物库' })).toHaveCount(0)
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(6)

  await page.getByRole('button', { name: '晚餐', exact: true }).click()
  await expect(page.getByRole('button', { name: '加一份豆腐' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '食物库' })).toBeVisible()
  await expect(page.getByRole('button', { name: '减一份全麦面包' })).toBeVisible()
  await expect(page.getByRole('button', { name: '记入晚餐 · 1 项 · 5 g' })).toBeEnabled()
})

// A finished workout of yesterday with one set, that followed no plan.
async function seedPastWorkout(page: Page) {
  const at = earlierToday() - DAY_MS
  const start = new Date(at)
  const instant = start.toISOString()
  const row = { userId: null, deletedAt: null, createdAt: instant, updatedAt: instant }
  const workoutId = uuidv7(at)
  const workoutExerciseId = uuidv7(at + 1)
  await put(page, {
    workouts: [
      {
        ...row,
        id: workoutId,
        startedAt: instant,
        endedAt: instant,
        planDayId: null,
        localDate: start.toLocaleDateString('en-CA'),
        note: null,
        restStartedAt: null,
        restEndsAt: null,
      },
    ],
    workoutExercises: [
      {
        ...row,
        id: workoutExerciseId,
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
        id: uuidv7(at + 2),
        workoutId,
        workoutExerciseId,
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
        completedAt: instant,
      },
    ],
  })
}

for (const [locale, heading] of [
  ['zh-CN', '常见食物'],
  ['en-GB', 'Everyday foods'],
] as const) {
  test.describe(`on a 360 px phone in ${locale}`, () => {
    test.use({ locale })

    test('a food row keeps its height when it is chosen', async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 780 })
      await page.goto('/food/add')
      await expect(page.getByRole('heading', { name: heading })).toBeVisible()
      const rows = page.locator('main li')
      const heights = () =>
        rows.evaluateAll((all) => all.map((row) => row.getBoundingClientRect().height))
      const before = await heights()
      expect(before.length).toBeGreaterThan(0)
      // The last button of a row is its plus; twice, so a minus and a count show.
      for (const plus of await rows.locator('button:last-child').all()) {
        await plus.click()
        await plus.click()
      }
      await expect(rows.first().locator('[aria-live]')).toHaveText('2')
      expect(await heights()).toEqual(before)
    })
  })
}

// ROADMAP M7-95: the Workout tab led with an empty workout there.
test('the Workout tab of a first day leads to a plan too', async ({ page }) => {
  await page.goto('/workout')
  const main = page.getByRole('main')
  await expect(main.getByRole('button', { name: '开始训练' })).toBeVisible()
  await main.getByRole('link').first().click()
  await expect(page).toHaveURL(/\/workout\/templates\/?$/)
})
