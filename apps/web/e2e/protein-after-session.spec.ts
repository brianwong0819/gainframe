import { expect, type Page, test } from '@playwright/test'

import { put, uuidv7 } from './seed'

// ROADMAP M4-14: on a day with a hard session, in the evening, a large protein
// gap names the session on Today's verdict line, and the fill list follows.
test.use({ locale: 'zh-CN', timezoneId: 'Asia/Kuala_Lumpur' })

const BENCH = '00000000-0000-7000-8000-000000000001'
const EVENING = new Date('2026-12-02T19:30:00+08:00')
const AFTERNOON = new Date('2026-12-02T15:00:00+08:00')

// A 140 g protein target, 40 g eaten at lunch, and this morning's workout of
// `workingSets` working sets after two warm-ups.
async function seed(page: Page, workingSets: number) {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
  const base = { userId: null, deletedAt: null }
  const row = (at: Date) => {
    const instant = at.toISOString()
    return { ...base, createdAt: instant, updatedAt: instant }
  }
  const morning = new Date('2026-12-02T08:00:00+08:00')
  const lunch = new Date('2026-12-02T12:30:00+08:00')
  const ended = new Date(morning.getTime() + 70 * 60 * 1000)
  const workoutId = uuidv7(morning.getTime())
  const slotId = uuidv7(morning.getTime() + 1)
  const mealId = uuidv7(lunch.getTime())
  const sets = Array.from({ length: workingSets + 2 }, (_, position) => {
    const done = new Date(morning.getTime() + (position + 1) * 3 * 60 * 1000)
    return {
      ...row(done),
      id: uuidv7(done.getTime()),
      workoutExerciseId: slotId,
      workoutId,
      exerciseId: BENCH,
      position,
      kind: position < 2 ? 'warmup' : 'working',
      weightKg: position < 2 ? 40 : 60,
      reps: 8,
      rpe: null,
      durationS: null,
      distanceM: null,
      level: null,
      energyKcal: null,
      avgHeartRateBpm: null,
      inclinePct: null,
      floors: null,
      completedAt: done.toISOString(),
    }
  })
  await put(page, {
    profiles: [
      {
        ...row(new Date('2026-11-01T08:00:00+08:00')),
        id: uuidv7(Date.parse('2026-11-01T08:00:00+08:00')),
        proteinMode: 'fixed',
        proteinValue: 140,
        kcalTarget: 2800,
        sex: null,
        birthYear: null,
        heightCm: null,
        activityLevel: null,
        phase: 'bulk',
        timeZone: null,
        kcalTargetSetAt: null,
      },
    ],
    workouts: [
      {
        ...row(morning),
        id: workoutId,
        startedAt: morning.toISOString(),
        endedAt: ended.toISOString(),
        planDayId: null,
        localDate: '2026-12-02',
        note: null,
        restStartedAt: null,
        restEndsAt: null,
      },
    ],
    workoutExercises: [
      {
        ...row(morning),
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
    workoutSets: sets,
    meals: [
      {
        ...row(lunch),
        id: mealId,
        eatenAt: lunch.toISOString(),
        localDate: '2026-12-02',
        mealType: 'lunch',
        name: null,
        photoKey: null,
      },
    ],
    mealItems: [
      {
        ...row(lunch),
        id: uuidv7(lunch.getTime() + 1),
        mealId,
        position: 0,
        name: '鸡胸肉',
        grams: 130,
        proteinG: 40,
        kcal: 215,
        source: 'manual',
        aiRaw: null,
      },
    ],
  })
  await page.reload()
}

function proteinCard(page: Page) {
  return page.locator('section').filter({ has: page.getByRole('button', { name: /^修改/ }) })
}

test('a hard session with a large gap in the evening names the session and the gap', async ({
  page,
}) => {
  await page.clock.setFixedTime(EVENING)
  await seed(page, 14)
  const card = proteinCard(page)
  await expect(card.getByText('今天练过了', { exact: true })).toBeVisible()
  await expect(card.getByText('14 组 · 睡前把蛋白补上')).toBeVisible()
  await expect(card.getByRole('heading', { name: '蛋白质' })).toBeVisible()
  await expect(card.getByText('比进度慢')).toBeHidden()
})

test('the pace line stays before the evening', async ({ page }) => {
  await page.clock.setFixedTime(AFTERNOON)
  await seed(page, 14)
  const card = proteinCard(page)
  await expect(card.getByRole('heading', { name: '今天练过了' })).toBeVisible()
  await expect(card.getByText('比进度慢')).toBeVisible()
  await expect(card.getByText('14 组 · 睡前把蛋白补上')).toBeHidden()
})

test('the pace line stays after a light session', async ({ page }) => {
  await page.clock.setFixedTime(EVENING)
  await seed(page, 8)
  const card = proteinCard(page)
  await expect(card.getByRole('heading', { name: '今天练过了' })).toBeVisible()
  await expect(card.getByText('比进度慢')).toBeVisible()
  await expect(card.getByText('14 组 · 睡前把蛋白补上')).toBeHidden()
})
