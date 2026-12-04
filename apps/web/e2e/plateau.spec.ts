import { expect, type Page, test } from '@playwright/test'

import { DAY_MS, put, uuidv7 } from './seed'

// ROADMAP M4-13 and M5-04: a bench press whose estimated 1RM has not passed
// its best of 30 days ago in five workouts shows the plateau in amber on the
// strength card and on its page, with the rule-based suggestion from the sets
// of the plateau's span.
test.use({ locale: 'zh-CN' })

const BENCH = '00000000-0000-7000-8000-000000000001'

// One workout each of these days ago: 60 kg × 10 first, then 60 kg × 8, three
// sets each, inside an 8 to 12 rep range.
async function seedFlatBench(page: Page) {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
  const now = Date.now()
  const workouts = []
  const slots = []
  const sets = []
  for (const [index, daysAgo] of [30, 24, 18, 12, 6, 2].entries()) {
    const at = new Date(now - daysAgo * DAY_MS - 60 * 60 * 1000)
    const started = at.toISOString()
    const ended = new Date(at.getTime() + 45 * 60 * 1000).toISOString()
    const row = { userId: null, deletedAt: null, createdAt: started, updatedAt: ended }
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
      repsMin: 8,
      repsMax: 12,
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
        weightKg: 60,
        reps: index === 0 ? 10 : 8,
        rpe: null,
        completedAt: new Date(at.getTime() + (5 + position * 4) * 60 * 1000).toISOString(),
      })
    }
  }
  await put(page, { workouts, workoutExercises: slots, workoutSets: sets })
}

test('a flat lift is amber on the strength card and its page suggests one change', async ({
  page,
}) => {
  await seedFlatBench(page)
  await page.goto('/progress')
  const row = page.getByRole('link', { name: '杠铃卧推 的力量变化' })
  await expect(row.getByText('4 周没涨')).toBeVisible()
  await expect(row.getByText('4 周没涨')).toHaveClass(/text-short/)

  await row.click()
  await expect(page.getByRole('heading', { name: '杠铃卧推', level: 1 })).toBeVisible()
  await expect(page.getByText('4 周没涨', { exact: true })).toHaveClass(/text-short/)
  const advice = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: '怎么突破 · 按你的记录算' }) })
  // Chest: 15 sets in the 30 days since the best, 3.5 a week, under the
  // 10-set target zone.
  await expect(advice.getByText('每周多练 2 组胸')).toBeVisible()
  await expect(advice.getByText(/停滞这 4 周，胸平均每周 3.5 组/)).toBeVisible()
  await expect(advice.getByText(/之后练了 5 次都没超过/)).toBeVisible()
})
