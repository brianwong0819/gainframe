import { expect, type Page, test } from '@playwright/test'

import { dataLoaded, trackReads } from './loaded'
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

// A bench press workout with a set of `weightKg` × 5, `daysAgo` days ago.
async function putBench(page: Page, daysAgo: number, weightKg: number): Promise<string> {
  const at = earlierToday() - daysAgo * DAY_MS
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
        weightKg,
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

// A man of 25 who weighed 70 kg `daysAgo` days ago.
async function putBody(page: Page, daysAgo: number) {
  const at = earlierToday() - daysAgo * DAY_MS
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

// The app creates its database on the first page.
async function openApp(page: Page) {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
}

const standingOf = (page: Page) => page.locator('section').filter({ hasText: '和力量举选手比' })
// On Progress it is the foot of the strength card (M7-18).
const placesOf = (page: Page) => page.getByRole('region', { name: '和力量举选手比' })

test('the standing asks for what is missing, then places the lift in its group', async ({
  page,
}) => {
  await openApp(page)
  await putBench(page, 2, 70)
  await page.goto(`/progress/exercise#${BENCH}`)
  const standing = standingOf(page)
  await expect(standing).toContainText('补上性别、出生年份、最近 14 天的体重')
  await expect(standing.getByRole('link', { name: '去填' })).toHaveAttribute(
    'href',
    '/food#targets',
  )

  await putBody(page, 3)
  await page.reload()
  await expect(standing).toContainText('体重 66–74 kg，18–35 岁')
  await expect(standing.getByText(/^\d+%$/)).toBeVisible()
  await expect(standing).toContainText('OpenPowerlifting')
  // How it is worked out opens in place; the group above it stays.
  await expect(standing).not.toContainText('仅供参考')
  await standing.getByRole('button', { name: '怎么比的' }).click()
  await expect(standing).toContainText('的 70 kg × 5 估算 1RM 81.7 kg')
  await expect(standing).toContainText('仅供参考')
  await expect(standing).toContainText('体重 66–74 kg，18–35 岁')
  await standing.getByRole('button', { name: '怎么比的' }).click()
  await expect(standing).not.toContainText('仅供参考')
})

// M8-05: under the 5th percentile the way into the table replaces "under 5%".
test('a lift under the table shows the 1RM that enters it and how far away it is', async ({
  page,
}) => {
  await openApp(page)
  await putBench(page, 2, 40)
  await putBody(page, 3)
  await page.goto('/progress')
  const row = placesOf(page).getByRole('link')
  await expect(row).toHaveText(/^杠铃卧推估算 1RM [\d.]+ kg 就超过 5%还差 [\d.]+ kg$/)
  const text = (await row.textContent()) ?? ''
  const [target = 0, missing = 0] = [/1RM ([\d.]+) kg/, /还差 ([\d.]+) kg/].map((figure) =>
    Number(figure.exec(text)?.[1]),
  )
  // 40 kg × 5 is an estimated 46.7 kg.
  expect(target - missing).toBeCloseTo(46.7)

  await row.click()
  await expect(page.getByRole('heading', { name: '杠铃卧推', level: 1 })).toBeVisible()
  const standing = standingOf(page)
  await expect(standing).toContainText(
    `还差 ${missing.toString()} kg估算 1RM 到 ${target.toString()} kg，就超过 5%`,
  )
  await expect(standing).toContainText('体重 66–74 kg，18–35 岁')
  await expect(standing).not.toContainText('不到')
})

test('the summary and the exercise detail show the same standing', async ({ page }) => {
  await openApp(page)
  const workoutId = await putBench(page, 2, 70)
  await putBody(page, 3)
  await page.goto(`/workout/summary#${workoutId}`)
  const line = page.getByText(/^超过 \d+% 的力量举选手（66–74 kg、同年龄段）$/)
  await expect(line).toBeVisible()
  const share = /\d+%/.exec((await line.textContent()) ?? '')?.[0] ?? 'missing'

  await page.goto('/workout/exercises')
  await page.getByRole('button', { name: /^杠铃卧推/ }).click()
  await expect(page.getByRole('dialog').getByText(share, { exact: true })).toBeVisible()
})

// M1-31: the same place after every workout says nothing new.
test('the summary names the standing only when the workout raised it to a new step', async ({
  page,
}) => {
  await openApp(page)
  await putBody(page, 4)
  const line = page.getByText(/的力量举选手（/)
  const open = async (workoutId: string) => {
    await page.goto(`/workout/summary#${workoutId}`)
    await page.reload()
    await expect(page.getByRole('heading', { name: '杠铃卧推' })).toBeVisible()
  }
  await open(await putBench(page, 3, 40))
  await expect(line).toHaveCount(0)
  await open(await putBench(page, 2, 70))
  await expect(line).toBeVisible()
  await open(await putBench(page, 1, 70))
  await expect(line).toHaveCount(0)
})

test('the chart shows the place among powerlifters over time', async ({ page }) => {
  await openApp(page)
  await putBody(page, 13)
  await putBench(page, 12, 50)
  await putBench(page, 7, 70)
  await putBench(page, 2, 80)
  await page.goto(`/progress/exercise#${BENCH}`)
  const share = await standingOf(page)
    .getByText(/^\d+%$/)
    .textContent()
  await page.getByRole('button', { name: '和选手比', exact: true }).click()
  const chart = page.locator('section').filter({ hasText: '和选手比 · ' })
  await expect(chart).toContainText(share ?? 'missing')
  await expect(chart).toContainText('在涨')
  // The first day lay under the table: no figure for it, nor for the change.
  await expect(chart).not.toContainText('以来')
  const recent = page.getByRole('listitem').filter({ hasText: '50 kg × 5' })
  await expect(recent).toContainText('<5')
})

// M8-04: the comparison is found from the Progress page, not only on the page
// of each lift.
test('the sample leads from Today to the full comparison by taps', async ({ page }) => {
  await trackReads(page)
  await page.goto('/')
  await page.getByRole('button', { name: '看示例数据' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
  // The sample's cards land above the link one after the other (L-114).
  await dataLoaded(page)
  await page.getByRole('link', { name: /^进度/ }).click()
  await expect(page.getByRole('heading', { name: '进度', level: 1 })).toBeVisible()
  const card = placesOf(page)
  await expect(card.getByRole('listitem')).toHaveText([/^杠铃深蹲/, /^杠铃卧推/])
  await card.getByRole('link', { name: /^杠铃卧推\s*估算 1RM [\d.]+ kg 就超过 5%\s*还差/ }).click()
  await expect(page.getByRole('heading', { name: '杠铃卧推', level: 1 })).toBeVisible()
  await expect(standingOf(page)).toContainText('同组：')
})

test('Progress asks once for what is missing, and a weigh-in there brings the places', async ({
  page,
}) => {
  await openApp(page)
  await page.goto('/progress')
  await expect(page.getByRole('heading', { name: '进度', level: 1 })).toBeVisible()
  await expect(page.getByRole('link', { name: /卧推/ })).toHaveCount(0)
  await expect(placesOf(page)).toHaveCount(0)

  await putBench(page, 2, 70)
  await page.reload()
  await expect(placesOf(page)).toContainText('补上性别、出生年份、最近 14 天的体重')
  await expect(placesOf(page).getByRole('link', { name: '去填' })).toHaveAttribute(
    'href',
    '/food#targets',
  )

  // A weigh-in too old to compare with: only the weight is asked for.
  await putBody(page, 20)
  await page.reload()
  await expect(placesOf(page)).toContainText('补上最近 14 天的体重')
  await placesOf(page).getByRole('button', { name: '去记体重' }).click()
  await page.getByRole('dialog').getByRole('button', { name: /^记下/ }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(placesOf(page).getByRole('link')).toHaveText(/^杠铃卧推超过 \d+%$/)
})
