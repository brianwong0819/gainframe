import { expect, type Page, test } from '@playwright/test'

import { DAY_MS, earlierToday, put, uuidv7 } from './seed'

// ROADMAP M8-03: where a bench press sits among powerlifters, on the
// exercise's page, in its detail and in the workout summary, and what the
// screen asks for while something is missing.
test.use({ locale: 'zh-CN' })

const BENCH = '00000000-0000-7000-8000-000000000001'

const rowAt = (ms: number) => {
  const instant = new Date(ms).toISOString()
  return { userId: null, deletedAt: null, createdAt: instant, updatedAt: instant }
}
const localDate = (ms: number) => new Date(ms).toLocaleDateString('en-CA')

// One bench press workout two days ago with a set of 70 kg × 5.
async function seedBench(page: Page): Promise<string> {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
  const at = earlierToday() - 2 * DAY_MS
  const row = rowAt(at)
  const workoutId = uuidv7(at)
  const slotId = uuidv7(at + 1)
  await put(page, {
    workouts: [
      {
        ...row,
        id: workoutId,
        startedAt: row.createdAt,
        endedAt: new Date(at + 45 * 60 * 1000).toISOString(),
        planDayId: null,
        localDate: localDate(at),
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
        id: uuidv7(at + 2),
        workoutExerciseId: slotId,
        workoutId,
        exerciseId: BENCH,
        position: 0,
        kind: 'working',
        weightKg: 70,
        reps: 5,
        rpe: null,
        durationS: null,
        distanceM: null,
        level: null,
        energyKcal: null,
        avgHeartRateBpm: null,
        inclinePct: null,
        floors: null,
        completedAt: new Date(at + 5 * 60 * 1000).toISOString(),
      },
    ],
  })
  return workoutId
}

// A man of 25 who weighed 70 kg three days ago.
async function seedBody(page: Page) {
  const at = earlierToday() - 3 * DAY_MS
  const row = rowAt(at)
  await put(page, {
    profiles: [
      {
        ...row,
        id: uuidv7(at),
        proteinMode: 'fixed',
        proteinValue: 140,
        kcalTarget: 2800,
        sex: 'male',
        birthYear: new Date().getFullYear() - 25,
        heightCm: 175,
        activityLevel: 'moderate',
        phase: 'bulk',
        timeZone: null,
        kcalTargetSetAt: row.createdAt,
      },
    ],
    bodyMetrics: [
      {
        ...row,
        id: uuidv7(at + 1),
        measuredAt: row.createdAt,
        localDate: localDate(at),
        weightKg: 70,
        bodyFatPct: null,
        skeletalMuscleKg: null,
        fatMassKg: null,
        source: 'manual',
      },
    ],
  })
}

const standingOf = (page: Page) => page.locator('section').filter({ hasText: '和力量举选手比' })

test('the standing asks for what is missing, then places the lift in its group', async ({
  page,
}) => {
  await seedBench(page)
  await page.goto(`/progress/exercise#${BENCH}`)
  const standing = standingOf(page)
  await expect(standing).toContainText('补上性别、出生年份、最近 14 天的体重')
  await expect(standing.getByRole('link', { name: '去饮食页' })).toHaveAttribute('href', /^\/food/)

  await seedBody(page)
  await page.reload()
  await expect(standing).toContainText('体重 66–74 kg，18–35 岁')
  await expect(standing).toContainText('的 70 kg × 5 估算 1RM 81.7 kg')
  await expect(standing).toContainText('仅供参考')
  await expect(standing.getByText(/^\d+%$/)).toBeVisible()
})

test('the summary and the exercise detail show the same standing', async ({ page }) => {
  const workoutId = await seedBench(page)
  await seedBody(page)
  await page.goto(`/workout/summary#${workoutId}`)
  const line = page.getByText(/^超过 \d+% 的力量举选手（66–74 kg、同年龄段）$/)
  await expect(line).toBeVisible()
  const share = /\d+%/.exec((await line.textContent()) ?? '')?.[0] ?? 'missing'

  await page.goto('/workout/exercises')
  await page.getByRole('button', { name: /^杠铃卧推/ }).click()
  await expect(page.getByRole('dialog').getByText(share, { exact: true })).toBeVisible()
})
