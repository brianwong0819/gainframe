import { expect, type Page, test } from '@playwright/test'

import { DAY_MS, earlierToday, put, putPlan, signInAs, uuidv7 } from './seed'

// ROADMAP M4-13 and M5-04: a bench press whose estimated 1RM has not passed
// its best of 30 days ago in five workouts shows the plateau in amber on the
// strength card and on its page, with the rule-based suggestion from the sets
// of the plateau's span.
test.use({ locale: 'zh-CN' })

const BENCH = '00000000-0000-7000-8000-000000000001'
const PULL_UP = '00000000-0000-7000-8000-000000000012'

// One workout each of these days ago: 10 reps first, then 8, three sets each
// at `weightKg` (added load for a bodyweight exercise), inside an 8 to 12 rep
// range; `setsEach` and `laterReps` change that.
async function seedFlat(
  page: Page,
  exerciseId: string,
  weightKg: number,
  { setsEach = 3, laterReps = 8 } = {},
) {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
  const now = earlierToday()
  const workouts = []
  const slots = []
  const sets = []
  for (const [index, daysAgo] of [30, 24, 18, 12, 6, 2].entries()) {
    const at = new Date(now - daysAgo * DAY_MS)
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
      exerciseId,
      position: 0,
      supersetGroup: null,
      note: null,
      repsMin: 8,
      repsMax: 12,
      restS: null,
      planNote: null,
    })
    for (let position = 0; position < setsEach; position += 1) {
      sets.push({
        ...row,
        id: uuidv7(at.getTime() + 2 + position),
        workoutExerciseId: slotId,
        workoutId,
        exerciseId,
        position,
        kind: 'working',
        weightKg,
        reps: index === 0 ? 10 : laterReps,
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

test('a flat lift is amber on the strength card and its page suggests one change', async ({
  page,
}) => {
  await seedFlat(page, BENCH, 60)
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
  await expect(advice.getByText(/停滞这\s4\s周，胸平均每周\s3\.5\s组/)).toBeVisible()
  await expect(advice.getByText(/之后练了\s5\s次都没超过/)).toBeVisible()
})

test("the model's explanation follows the suggestion with the AI tag and real numbers", async ({
  page,
}) => {
  await seedFlat(page, BENCH, 60)
  const at = new Date(Date.now() - DAY_MS).toISOString()
  const best = new Date(earlierToday() - 30 * DAY_MS).toLocaleDateString('en-CA')
  const row = { userId: 'user', deletedAt: null, createdAt: at, updatedAt: at }
  const analysis = {
    why: '停了 {weeks_flat}，胸每周只有 {sets_week_chest}。',
    next: '每周加 {add_sets}。',
  }
  // An analysis of an earlier plateau of the same lift is not shown.
  const earlier = { ...analysis, why: '早先的分析' }
  const stored = (bestDate: string, text: typeof analysis) => ({
    ...row,
    id: uuidv7(Date.now() - DAY_MS + (bestDate === best ? 0 : 1)),
    exerciseId: BENCH,
    bestDate,
    localDate: new Date().toLocaleDateString('en-CA'),
    snapshot: {
      exerciseId: BENCH,
      bestDate,
      measure: 'e1rm',
      advice: 'moreSets',
      adviceReason: null,
      muscle: 'chest',
      zones: { chest: 'low' },
      phase: 'bulk',
      facts: {
        weeks_flat: { value: 4, unit: 'weeks' },
        sets_week_chest: { value: 3.5, unit: 'sets' },
        add_sets: { value: 2, unit: 'sets' },
      },
    },
    analysis: { zh: text, en: text },
    model: 'claude-haiku-5-5',
    promptVersion: 1,
  })
  await put(page, { plateauAnalyses: [stored(best, analysis), stored('2026-01-05', earlier)] })
  await page.goto(`/progress/exercise#${BENCH}`)
  const why = page.getByTestId('plateau-why')
  await expect(why.getByText('为什么停滞')).toBeVisible()
  await expect(why.getByText('AI', { exact: true })).toBeVisible()
  await expect(why.getByText('停了 4 周，胸每周只有 3.5 组。')).toBeVisible()
  await expect(why.getByText('每周加 2 组。')).toBeVisible()
  await expect(page.getByText('早先的分析')).toHaveCount(0)
})

test('a bodyweight exercise stuck at its most reps suggests load or a harder variant', async ({
  page,
}) => {
  await seedFlat(page, PULL_UP, 0)
  await page.goto('/progress')
  const row = page.getByRole('link', { name: '引体向上 的力量变化' })
  await expect(row.getByText('4 周没涨')).toBeVisible()

  await row.click()
  await expect(page.getByRole('heading', { name: '引体向上', level: 1 })).toBeVisible()
  const advice = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: '怎么突破 · 按你的记录算' }) })
  // Back: 15 sets in 30 days, 3.5 a week, under the target zone, so sets come
  // first; the weight is never lowered.
  await expect(advice.getByText('每周多练 2 组背')).toBeVisible()
  await expect(advice.getByText(/之后练了\s5\s次都没超过/)).toBeVisible()
  await expect(advice.getByText(/自重 × 10/)).toBeVisible()
})

test('a bodyweight exercise with added load is not called stuck', async ({ page }) => {
  await seedFlat(page, PULL_UP, 5)
  await page.goto('/progress')
  const row = page.getByRole('link', { name: '引体向上 的力量变化' })
  await expect(row).toBeVisible()
  await expect(row.getByText('4 周没涨')).toHaveCount(0)
})

// M6-04: for a member of the AI group the plateau card opens the coach with
// the question about that lift filled in, and the coach's first suggested
// question names the same lift.
test('a flat lift can be taken to the coach in one tap', async ({ page }) => {
  await seedFlat(page, BENCH, 60)
  await signInAs(page, ['ai'])
  await page.goto(`/progress/exercise#${BENCH}`)
  await page.getByRole('link', { name: '问教练' }).click()
  await expect(page).toHaveURL(/\/coach\/?$/)
  await expect(page.getByRole('textbox', { name: '问题' })).toHaveValue(
    /卧推 \d+ 周没涨，为什么？$/,
  )
  await expect(page.getByRole('button', { name: /卧推 \d+ 周没涨，为什么？$/ })).toBeVisible()
})

// ROADMAP M9-06: the extra sets go to the lift in the current plan in one tap,
// the card then points at the plan, and the toast's Undo puts the sets back.
test('one tap puts the suggested sets into the plan and Undo takes them out', async ({ page }) => {
  await seedFlat(page, BENCH, 60)
  await putPlan(page, '推', [BENCH], 3)
  await page.goto(`/progress/exercise#${BENCH}`)
  const changes = page.getByRole('list', { name: '写进当前计划的改动' })
  await expect(changes.getByText('推', { exact: true })).toBeVisible()
  await expect(changes.getByText('3 → 5 组')).toBeVisible()

  const apply = page.getByRole('button', { name: '写进计划' })
  await apply.click()
  await expect(page.getByText('计划已加 2 组', { exact: true })).toBeVisible()
  await expect(page.getByText(/计划里「推」的杠铃卧推是 5 组，最近平均练 3 组/)).toBeVisible()
  await expect(apply).toHaveCount(0)

  await page.getByRole('button', { name: '撤销' }).click()
  await expect(changes.getByText('3 → 5 组')).toBeVisible()
  await expect(apply).toBeVisible()
})

test('a lighter week halves the next workout, says so, and can be cancelled', async ({ page }) => {
  // Ten sets a workout: enough for the chest, and not stuck at the bottom of the
  // range, so the suggestion is rest.
  await seedFlat(page, BENCH, 60, { setsEach: 10, laterReps: 9 })
  await putPlan(page, '推', [BENCH], 4)
  await page.goto(`/progress/exercise#${BENCH}`)
  const start = page.getByRole('button', { name: '开始轻松周' })
  await start.click()
  await expect(page.getByRole('heading', { name: '轻松周' })).toBeVisible()
  await expect(start).toHaveCount(0)

  await page.getByRole('button', { name: '提前结束' }).click()
  await page.getByRole('button', { name: '确定结束？' }).click()
  await start.click()
  await expect(page.getByText(/之后自动恢复原计划/)).toBeVisible()

  await page.goto('/workout')
  await expect(page.getByText(/^轻松周 · 约/)).toBeVisible()
  await page.getByRole('button', { name: '开始「推」' }).click()
  await expect(page.getByText('每个动作做一半的组数，重量不变')).toBeVisible()
  await expect(page.getByRole('button', { name: '完成第 2 组', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: '完成第 3 组', exact: true })).toHaveCount(0)
  await expect(page.getByRole('textbox', { name: '第 1 组重量' })).toHaveValue('60')
})

const stalledCard = (page: Page) =>
  page.locator('section').filter({ has: page.getByRole('heading', { name: '力量停滞' }) })

// ROADMAP M4-20: Today names the stalled lift with its suggestion, one tap from
// the reasons, and leaves it alone once it is put away.
test('Today suggests what to do about a flat lift until it is put away', async ({ page }) => {
  await seedFlat(page, BENCH, 60)
  await page.reload()
  const card = stalledCard(page)
  await expect(card.getByText('杠铃卧推 4 周没涨')).toBeVisible()
  await expect(card.getByText('可以试试：每周多练 2 组胸。')).toBeVisible()
  await card.getByRole('link', { name: '看原因和做法' }).click()
  await expect(page.getByRole('heading', { name: '怎么突破 · 按你的记录算' })).toBeVisible()

  await page.getByRole('link', { name: '返回' }).click()
  await card.getByRole('button', { name: '这次停滞不再提醒' }).click()
  await expect(card).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
  await expect(card).toHaveCount(0)
})

// Usability rule 9: two sets a workout leave the chest under-trained as well,
// and the low-volume card asks for the same sets.
test('the low-volume card speaks for a flat lift of its muscle', async ({ page }) => {
  await seedFlat(page, BENCH, 60, { setsEach: 2 })
  await page.reload()
  await expect(page.getByText('胸练得偏少')).toBeVisible()
  await expect(stalledCard(page)).toHaveCount(0)

  await page.getByRole('button', { name: '这周不再提醒' }).click()
  await expect(page.getByText('胸练得偏少')).toHaveCount(0)
  await expect(stalledCard(page)).toHaveCount(0)
})

test('Today leaves out a flat exercise the user has deleted', async ({ page }) => {
  const id = uuidv7(Date.now() - 40 * DAY_MS)
  await seedFlat(page, id, 60)
  const at = new Date(Date.now() - 40 * DAY_MS).toISOString()
  const exercise = {
    id,
    userId: null,
    createdAt: at,
    updatedAt: at,
    deletedAt: null as string | null,
    nameZh: '自制推胸',
    nameEn: null,
    muscle: 'chest',
    secondaryMuscles: [],
    equipment: 'machine',
    defaultRestS: 90,
    cues: null,
    logType: 'weight_reps',
  }
  await put(page, { exercises: [exercise] })
  await page.reload()
  await expect(stalledCard(page).getByText('自制推胸 4 周没涨')).toBeVisible()

  await put(page, { exercises: [{ ...exercise, deletedAt: new Date().toISOString() }] })
  await page.reload()
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
  await expect(stalledCard(page)).toHaveCount(0)
})
