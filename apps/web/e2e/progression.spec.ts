import { expect, test } from '@playwright/test'

import { DAY_MS, put, uuidv7 } from './seed'

// ROADMAP M4-10: after every set of an exercise reached the top of its plan
// range, its next plan day starts one weight step heavier and says why.
test.use({ locale: 'zh-CN' })

const BENCH = '00000000-0000-7000-8000-000000000001'

test('a plan day after a full-range workout starts one step heavier, with the reason', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()

  const at = Date.now() - 2 * DAY_MS
  const started = new Date(at).toISOString()
  const row = { userId: null, deletedAt: null, createdAt: started, updatedAt: started }
  const planId = uuidv7(at)
  const dayId = uuidv7(at + 1)
  const workoutId = uuidv7(at + 2)
  const slotId = uuidv7(at + 3)
  const range = { repsMin: 8, repsMax: 12 }
  await put(page, {
    plans: [{ ...row, id: planId, name: '上肢', activatedAt: started }],
    planDays: [{ ...row, id: dayId, planId, name: '推', position: 0 }],
    planItems: [
      {
        ...row,
        id: uuidv7(at + 4),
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
    workouts: [
      {
        ...row,
        id: workoutId,
        startedAt: started,
        endedAt: new Date(at + 45 * 60 * 1000).toISOString(),
        planDayId: dayId,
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
        ...range,
        restS: null,
        planNote: null,
      },
    ],
    workoutSets: [0, 1, 2].map((position) => ({
      ...row,
      id: uuidv7(at + 5 + position),
      workoutExerciseId: slotId,
      workoutId,
      exerciseId: BENCH,
      position,
      kind: 'working',
      weightKg: 60,
      reps: 12,
      rpe: null,
      completedAt: new Date(at + (5 + position * 4) * 60 * 1000).toISOString(),
    })),
  })

  // Dexie does not see rows written straight into IndexedDB until the page loads again.
  await page.goto('/workout')
  await page.getByRole('button', { name: '开始「推」' }).click()
  const card = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: '杠铃卧推' }) })
  await expect(card.getByText('上次 3 组都做满 12 次 → 加 2.5 kg')).toBeVisible()
  await expect(page.getByRole('textbox', { name: '第 1 组重量' })).toHaveValue('62.5')
  await expect(page.getByRole('textbox', { name: '第 1 组次数' })).toHaveValue('8')
})
