import { expect, type Page, test } from '@playwright/test'

import { DAY_MS, earlierToday, put, uuidv7 } from './seed'

// ROADMAP M4-10 and M4-15: after every set of an exercise reached the top of
// its plan range in two workouts in a row, its next plan day starts one weight
// step heavier and says why; after only one, the weight stays and the line
// says one more is needed. The user can turn the suggestion off in Settings.
test.use({ locale: 'zh-CN' })

const BENCH = '00000000-0000-7000-8000-000000000001'
const range = { repsMin: 8, repsMax: 12 }

// A plan with one day of bench press, and a finished workout of that day for
// each of `daysAgo`, every set at 60 kg × 12, or at the weight
// `weights` has for it.
async function seed(page: Page, daysAgo: readonly number[], weights: readonly number[] = []) {
  const today = earlierToday()
  const at = today - 10 * DAY_MS
  const created = new Date(at).toISOString()
  const row = { userId: null, deletedAt: null, createdAt: created, updatedAt: created }
  const planId = uuidv7(at)
  const dayId = uuidv7(at + 1)
  const logged = daysAgo.map((days, index) => {
    const start = today - days * DAY_MS
    const started = new Date(start).toISOString()
    const workoutId = uuidv7(start)
    const slotId = uuidv7(start + 1)
    const done = { ...row, createdAt: started, updatedAt: started }
    return {
      workout: {
        ...done,
        id: workoutId,
        startedAt: started,
        endedAt: new Date(start + 45 * 60 * 1000).toISOString(),
        planDayId: dayId,
        localDate: new Date(start).toLocaleDateString('en-CA'),
        note: null,
        restStartedAt: null,
        restEndsAt: null,
      },
      slot: {
        ...done,
        id: slotId,
        workoutId,
        exerciseId: BENCH,
        position: 0,
        supersetGroup: null,
        note: null,
        ...range,
        restS: null,
        planNote: null,
      },
      sets: [0, 1, 2].map((position) => ({
        ...done,
        id: uuidv7(start + 2 + position),
        workoutExerciseId: slotId,
        workoutId,
        exerciseId: BENCH,
        position,
        kind: 'working',
        weightKg: weights[index] ?? 60,
        reps: 12,
        rpe: null,
        durationS: null,
        distanceM: null,
        level: null,
        energyKcal: null,
        avgHeartRateBpm: null,
        inclinePct: null,
        floors: null,
        completedAt: new Date(start + (5 + position * 4) * 60 * 1000).toISOString(),
      })),
    }
  })
  await put(page, {
    plans: [{ ...row, id: planId, name: '上肢', activatedAt: created }],
    planDays: [{ ...row, id: dayId, planId, name: '推', position: 0 }],
    planItems: [
      {
        ...row,
        id: uuidv7(at + 2),
        planId,
        planDayId: dayId,
        exerciseId: BENCH,
        position: 0,
        supersetGroup: null,
        targetSets: 3,
        ...range,
        restS: null,
        note: null,
      },
    ],
    workouts: logged.map(({ workout }) => workout),
    workoutExercises: logged.map(({ slot }) => slot),
    workoutSets: logged.flatMap(({ sets }) => sets),
  })
}

async function startDay(page: Page) {
  // Dexie does not see rows written straight into IndexedDB until the page loads again.
  await page.goto('/workout')
  await page.getByRole('button', { name: '开始「推」' }).click()
  return page.locator('section').filter({ has: page.getByRole('heading', { name: '杠铃卧推' }) })
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
})

test('a plan day after one full-range workout keeps the weight and says one more is needed', async ({
  page,
}) => {
  await seed(page, [2])
  const card = await startDay(page)
  await expect(card.getByText('上次 3 组都做满 12 次 · 下次再做满就加重量')).toBeVisible()
  await expect(page.getByRole('textbox', { name: '第 1 组重量' })).toHaveValue('60')
  await expect(page.getByRole('textbox', { name: '第 1 组次数' })).toHaveValue('12')
})

test('a plan day after two full-range workouts starts one step heavier, with the reason', async ({
  page,
}) => {
  await seed(page, [4, 2])
  const card = await startDay(page)
  await expect(card.getByText('连续 2 次训练 3 组都做满 12 次 → 加 2.5 kg')).toBeVisible()
  await expect(page.getByRole('textbox', { name: '第 1 组重量' })).toHaveValue('62.5')
  await expect(page.getByRole('textbox', { name: '第 1 组次数' })).toHaveValue('8')
})

test('turned off in Settings, a plan day after two full-range workouts keeps the weight', async ({
  page,
}) => {
  await seed(page, [4, 2])
  await page.goto('/settings/weight-steps')
  const auto = page.getByRole('switch', { name: /^自动加重量/ })
  await expect(auto).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByRole('button', { name: '2 次' })).toHaveAttribute('aria-pressed', 'true')
  await auto.click()
  await expect(auto).toHaveAttribute('aria-checked', 'false')
  await expect(page.getByRole('button', { name: '2 次' })).toBeHidden()

  const card = await startDay(page)
  await expect(card.getByText(/做满/)).toBeHidden()
  await expect(page.getByRole('textbox', { name: '第 1 组重量' })).toHaveValue('60')
})

// ROADMAP M9-07: three weeks or more without the exercise start it lighter and
// bring the weight back over the next workouts.
test('a plan day after a break starts lighter, with the reason', async ({ page }) => {
  await seed(page, [26, 24])
  const card = await startDay(page)
  await expect(card.getByText('隔了 24 天没练 → 先从 55 kg 开始，再慢慢加回 60 kg')).toBeVisible()
  await expect(page.getByRole('textbox', { name: '第 1 组重量' })).toHaveValue('55')
  await expect(page.getByRole('textbox', { name: '第 1 组次数' })).toHaveValue('12')
})

test('the workout after the lighter one goes back to the old weight', async ({ page }) => {
  await seed(page, [26, 2], [60, 55])
  const card = await startDay(page)
  await expect(card.getByText('停练后慢慢加回 → 这次回到 60 kg')).toBeVisible()
  await expect(page.getByRole('textbox', { name: '第 1 组重量' })).toHaveValue('60')
})
