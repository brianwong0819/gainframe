import { expect, type Page, test } from '@playwright/test'

import { put, putFlatBulk, putPlan, uuidv7 } from './seed'

// ROADMAP M5-03: a group trained directly in the last four weeks that stayed
// under 5 sets in each of the last two weeks gets a card on Today, with a
// button to its exercises; dismissing it hides it until next Monday.
test.use({ locale: 'zh-CN', timezoneId: 'Asia/Kuala_Lumpur' })

const BENCH = '00000000-0000-7000-8000-000000000001'
const ROW = '00000000-0000-7000-8000-000000000015'
const SQUAT = '00000000-0000-7000-8000-000000000043'
// Friday; its week runs from Monday 30 November.
const FRIDAY = new Date('2026-12-04T09:00:00+08:00')
const NEXT_MONDAY = new Date('2026-12-07T09:00:00+08:00')

// Squat and row each week; bench for a while, then only two sets on Monday 30
// November. Wednesday's session keeps the week from 1 December trained, so the
// rule still holds on the next Monday.
const SESSIONS: [string, Record<string, number>][] = [
  ['2026-11-09', { [BENCH]: 8, [SQUAT]: 8, [ROW]: 8 }],
  ['2026-11-16', { [BENCH]: 6, [SQUAT]: 8, [ROW]: 8 }],
  ['2026-11-23', { [SQUAT]: 8, [ROW]: 8 }],
  ['2026-11-30', { [BENCH]: 2, [SQUAT]: 8, [ROW]: 8 }],
  ['2026-12-02', { [SQUAT]: 6, [ROW]: 6 }],
]

async function seed(page: Page) {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
  const base = { userId: null, deletedAt: null }
  const workouts: unknown[] = []
  const workoutExercises: unknown[] = []
  const workoutSets: unknown[] = []
  for (const [localDate, counts] of SESSIONS) {
    const start = Date.parse(`${localDate}T18:00:00+08:00`)
    const at = (offset: number) => {
      const instant = new Date(start + offset * 60 * 1000).toISOString()
      return { ...base, createdAt: instant, updatedAt: instant }
    }
    const workoutId = uuidv7(start)
    workouts.push({
      ...at(0),
      id: workoutId,
      startedAt: new Date(start).toISOString(),
      endedAt: new Date(start + 90 * 60 * 1000).toISOString(),
      planDayId: null,
      localDate,
      note: null,
      restStartedAt: null,
      restEndsAt: null,
    })
    Object.entries(counts).forEach(([exerciseId, count], position) => {
      const slotId = uuidv7(start + position + 1)
      workoutExercises.push({
        ...at(0),
        id: slotId,
        workoutId,
        exerciseId,
        position,
        supersetGroup: null,
        note: null,
        repsMin: 8,
        repsMax: 12,
        restS: null,
        planNote: null,
      })
      for (let index = 0; index < count; index += 1) {
        const done = at(position * 25 + index * 3 + 1)
        workoutSets.push({
          ...done,
          id: uuidv7(Date.parse(done.createdAt) + position),
          workoutExerciseId: slotId,
          workoutId,
          exerciseId,
          position: index,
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
          completedAt: done.createdAt,
        })
      }
    })
  }
  await put(page, { workouts, workoutExercises, workoutSets })
  await page.reload()
}

function lowCard(page: Page) {
  return page.locator('section').filter({ has: page.getByRole('heading', { name: '训练量提醒' }) })
}

test('names the low group with its sets and opens its exercises', async ({ page }) => {
  await page.clock.setFixedTime(FRIDAY)
  await seed(page)
  const card = lowCard(page)
  await expect(card.getByText('胸练得偏少')).toBeVisible()
  await expect(card.getByText('近 7 天 2 组，之前 7 天 0 组')).toBeVisible()
  await expect(
    card.getByText(
      '近 4 周主要靠杠铃卧推练胸，但连续 2 周都不到 5 组。这周再练 3 组就回到有效区。',
    ),
  ).toBeVisible()

  await card.getByRole('link', { name: '找胸动作' }).click()
  await expect(page).toHaveURL(/\/workout\/exercises\/?#chest$/)
})

test('a dismissal hides the card until next Monday', async ({ page }) => {
  await page.clock.setFixedTime(FRIDAY)
  await seed(page)
  await lowCard(page).getByRole('button', { name: '这周不再提醒' }).click()
  await expect(lowCard(page)).toHaveCount(0)

  const stored = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const open = indexedDB.open('gainframe')
        open.onsuccess = () => {
          const request = open.result.transaction('dismissals').objectStore('dismissals').count()
          request.onsuccess = () => {
            open.result.close()
            resolve(request.result)
          }
        }
      }),
  )
  expect(stored).toBe(1)

  await page.reload()
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
  await expect(lowCard(page)).toHaveCount(0)

  await page.clock.setFixedTime(NEXT_MONDAY)
  await page.reload()
  await expect(lowCard(page).getByText('胸练得偏少')).toBeVisible()
})

// ROADMAP M9-06: with a chest exercise in the current plan the card writes the
// missing sets into it, then says the plan is ahead of the log.
test('one tap puts the missing sets into the plan and Undo takes them out', async ({ page }) => {
  await page.clock.setFixedTime(FRIDAY)
  await seed(page)
  await putPlan(page, '推', [BENCH, SQUAT], 2)
  await page.reload()
  const card = lowCard(page)
  // Three sets a week short with the one-day plan done 1.5 times a week: two
  // more a workout.
  const change = card.getByText('2 → 4 组')
  await expect(change).toBeVisible()
  await expect(card.getByRole('link', { name: '找胸动作' })).toHaveCount(0)

  await card.getByRole('button', { name: '写进计划' }).click()
  await expect(page.getByText('计划已加 2 组', { exact: true })).toBeVisible()
  await expect(card.getByText(/计划里「推」的杠铃卧推是 4 组，最近平均练 2 组/)).toBeVisible()
  await expect(card.getByRole('link', { name: '找胸动作' })).toBeVisible()

  await page.getByRole('button', { name: '撤销' }).click()
  await expect(change).toBeVisible()
})

// M7-18: Today shows one suggestion at a time, in line: the
// muscle card, the lifts that stalled (M4-20: squat and row here, always at the
// same weight and reps), then the energy target.
test('the next suggestion waits until the one before it is put away', async ({ page }) => {
  await page.clock.setFixedTime(FRIDAY)
  await seed(page)
  await putFlatBulk(page, FRIDAY.getTime())
  await page.reload()
  const energy = page.getByRole('heading', { name: '热量目标 · 近 3 周' })
  await expect(lowCard(page).getByText('胸练得偏少')).toBeVisible()
  const stalled = page.getByRole('heading', { name: '力量停滞' })
  await expect(stalled).toHaveCount(0)
  await expect(energy).toHaveCount(0)

  await lowCard(page).getByRole('button', { name: '这周不再提醒' }).click()
  await expect(lowCard(page)).toHaveCount(0)
  for (const lift of ['杠铃深蹲', '杠铃划船']) {
    await expect(page.getByText(`${lift} 3 周没涨`)).toBeVisible()
    await expect(energy).toHaveCount(0)
    await page.getByRole('button', { name: '这次停滞不再提醒' }).click()
    await expect(page.getByText(`${lift} 3 周没涨`)).toHaveCount(0)
  }
  await expect(stalled).toHaveCount(0)
  await expect(energy).toBeVisible()
})
