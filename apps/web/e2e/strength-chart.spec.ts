import { expect, type Page, test } from '@playwright/test'

import { dragAlongChart } from './chart-drag'
import { DAY_MS, earlierToday, put, uuidv7 } from './seed'

// ROADMAP M4-06: the strength card of the Progress page, the exercise page
// with its chart, and reading along the chart, timed by `dragAlongChart`.
test.use({ locale: 'zh-CN' })

const BENCH = '00000000-0000-7000-8000-000000000001'
const WORKOUTS = 12

// Twelve bench press workouts, one every six days up to today, the top set
// rising 2.5 kg every third workout; written straight into IndexedDB.
async function seedBench(page: Page) {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
  const now = earlierToday()
  const base = {
    userId: null,
    deletedAt: null,
  }
  const workouts = []
  const slots = []
  const sets = []
  for (let index = 0; index < WORKOUTS; index += 1) {
    const at = new Date(now - (WORKOUTS - 1 - index) * 6 * DAY_MS)
    const started = at.toISOString()
    const ended = new Date(at.getTime() + 45 * 60 * 1000).toISOString()
    const row = { ...base, createdAt: started, updatedAt: ended }
    const workoutId = uuidv7(at.getTime())
    const slotId = uuidv7(at.getTime() + 1)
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
    slots.push({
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
    })
    for (let position = 0; position < 3; position += 1) {
      sets.push({
        ...row,
        id: uuidv7(at.getTime() + 2 + position),
        workoutExerciseId: slotId,
        workoutId,
        exerciseId: BENCH,
        position,
        kind: 'working',
        weightKg: 60 + Math.floor(index / 3) * 2.5,
        reps: 8 - position,
        rpe: null,
        durationS: null,
        distanceM: null,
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

test('the exercise page charts the best set of each workout and reads it smoothly @timing', async ({
  page,
}) => {
  await seedBench(page)
  await page.goto('/progress')
  await page.getByRole('link', { name: '杠铃卧推 的力量变化' }).click()
  await expect(page).toHaveURL(/\/progress\/exercise#00000000-0000-7000-8000-000000000001$/)
  await expect(page.getByRole('heading', { name: '杠铃卧推', level: 1 })).toBeVisible()
  await expect(page.getByText('练过 12 次')).toBeVisible()

  const card = page
    .locator('section')
    .filter({ has: page.getByRole('img', { name: /每次训练最好的一组/ }) })
  const heading = card.getByRole('heading')
  await expect(heading).toHaveText('估算 1RM · 今天')
  await expect(card.getByText('在涨')).toBeVisible()
  await expect(card).toContainText('67.5 kg × 8')

  await dragAlongChart(page, WORKOUTS)
  // The hairline is on the first workout: 60 kg × 8.
  await expect(heading).not.toHaveText('估算 1RM · 今天')
  await expect(card).toContainText('60 kg × 8')
  await page.mouse.up()
  await expect(heading).toHaveText('估算 1RM · 今天')

  await page.getByRole('button', { name: '最重一组' }).click()
  await expect(card.getByRole('heading')).toHaveText('最重一组 · 今天')
  await expect(card.locator('.num.text-title')).toHaveText('67.5')
})

test('an exercise done once shows the first-days state', async ({ page }) => {
  await page.goto('/progress')
  await expect(page.getByText('练过的动作会列在这里，练两次就能看到变化。')).toBeVisible()

  await page.goto('/workout')
  await page.getByRole('button', { name: '开始训练' }).click()
  await page.getByRole('button', { name: '添加动作' }).click()
  await page.getByRole('searchbox').fill('杠铃卧推')
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^杠铃卧推/ })
    .click()
  await expect(page.getByRole('dialog')).toBeHidden()
  const weight = page.getByRole('textbox', { name: '第 1 组重量' })
  await weight.fill('40')
  await weight.press('Enter')
  await expect(weight).toHaveValue('40')
  await page.getByRole('main').getByRole('button', { name: '完成第 1 组' }).last().click()
  await expect(page.getByRole('button', { name: '取消完成第 1 组' })).toBeVisible()

  await page.goto('/progress')
  await page.getByRole('link', { name: '杠铃卧推 的力量变化' }).click()
  await expect(page.getByText('再练一次，就能画出变化。')).toBeVisible()
  await expect(page.locator('[data-chart-touch]')).toHaveCount(0)
})
