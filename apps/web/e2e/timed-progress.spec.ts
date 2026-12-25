import { expect, type Page, test } from '@playwright/test'

import { DAY_MS, earlierToday, put, uuidv7 } from './seed'

// ROADMAP M4-24: the exercise page of a hold and of a cardio exercise, and
// their rows on the Progress page's strength card.
test.use({ locale: 'zh-CN' })

const PLANK = '00000000-0000-7000-8000-000000000158'
const TREADMILL = '00000000-0000-7000-8000-000000000165'

interface Logged {
  daysAgo: number
  plankS: number
  walkS: number
  walkM: number
}

async function seed(page: Page, days: readonly Logged[]) {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
  const now = earlierToday()
  const base = { userId: null, deletedAt: null }
  const workouts = []
  const slots = []
  const sets = []
  for (const { daysAgo, plankS, walkS, walkM } of days) {
    const at = new Date(now - daysAgo * DAY_MS)
    const started = at.toISOString()
    const ended = new Date(at.getTime() + 45 * 60 * 1000).toISOString()
    const row = { ...base, createdAt: started, updatedAt: ended }
    const workoutId = uuidv7(at.getTime())
    workouts.push({
      ...row,
      id: workoutId,
      startedAt: started,
      endedAt: ended,
      planDayId: null,
      localDate: at.toLocaleDateString('en-CA'),
      note: null,
      restStartedAt: null,
      restEndsAt: null,
    })
    for (const [position, exerciseId] of [PLANK, TREADMILL].entries()) {
      const slotId = uuidv7(at.getTime() + 1 + position)
      slots.push({
        ...row,
        id: slotId,
        workoutId,
        exerciseId,
        position,
        supersetGroup: null,
        note: null,
        repsMin: null,
        repsMax: null,
        restS: null,
        planNote: null,
      })
      sets.push({
        ...row,
        id: uuidv7(at.getTime() + 3 + position),
        workoutExerciseId: slotId,
        workoutId,
        exerciseId,
        position: 0,
        kind: 'working',
        weightKg: 0,
        reps: 0,
        rpe: null,
        durationS: exerciseId === PLANK ? plankS : walkS,
        distanceM: exerciseId === PLANK ? null : walkM,
        level: null,
        energyKcal: null,
        avgHeartRateBpm: null,
        inclinePct: null,
        floors: null,
        completedAt: new Date(at.getTime() + (5 + position * 4) * 60 * 1000).toISOString(),
      })
    }
  }
  await put(page, { workouts, workoutExercises: slots, workoutSets: sets })
}

const twice = [
  { daysAgo: 7, plankS: 45, walkS: 1200, walkM: 1800 },
  { daysAgo: 0, plankS: 60, walkS: 1500, walkM: 2300 },
]

test('a hold and a cardio exercise show their chart, bests and recent workouts', async ({
  page,
}) => {
  await seed(page, twice)
  await page.goto('/progress')
  await expect(page.getByRole('heading', { name: '计时和有氧 · 每次训练' })).toBeVisible()
  await page.getByRole('link', { name: '平板支撑 的变化' }).click()
  await expect(page.getByRole('heading', { name: '平板支撑', level: 1 })).toBeVisible()
  await expect(page.getByText('练过 2 次')).toBeVisible()
  const hold = page
    .locator('section')
    .filter({ has: page.getByRole('img', { name: /每次训练的最长时间/ }) })
  await expect(hold.getByRole('heading')).toHaveText('最长时间 · 今天')
  await expect(hold.locator('.num.text-title')).toHaveText('1:00')
  await expect(hold.getByText('在涨')).toBeVisible()
  await expect(hold).toContainText('+0:15')
  await expect(page.getByRole('heading', { name: '最近几次 · 最好的一组' })).toBeVisible()
  await expect(page.getByRole('listitem')).toHaveCount(2)

  await page.goto(`/progress/exercise#${TREADMILL}`)
  await page.reload()
  const walk = page
    .locator('section')
    .filter({ has: page.getByRole('img', { name: /每次训练的总量/ }) })
  await expect(walk.getByRole('heading')).toHaveText('时间 · 今天')
  await expect(walk.locator('.num.text-title')).toHaveText('25:00')
  await expect(walk).toContainText('+5:00')
  await expect(walk.getByText('在涨')).toHaveCount(0)
  await expect(page.getByText('最远')).toBeVisible()
  await page.getByRole('button', { name: '距离' }).click()
  await expect(walk.getByRole('heading')).toHaveText('距离 · 今天')
  await expect(walk.locator('.num.text-title')).toHaveText('2.3')
  await expect(walk).toContainText('+0.5 km')
})

test('once, each says that one more workout draws the trend', async ({ page }) => {
  await seed(page, twice.slice(1))
  await page.goto(`/progress/exercise#${PLANK}`)
  await expect(page.getByText('再练一次，就能画出变化。')).toBeVisible()
  await expect(page.locator('[data-chart-touch]')).toHaveCount(0)
})
