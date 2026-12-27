import { expect, type Page, test } from '@playwright/test'

import { put, tokenFor, uuidv7 } from './seed'

// ROADMAP M5-06: last week's report, stored by the server's Monday job and
// pulled to the device, shows on Today with its figures and the model's text
// filled in from the snapshot, behind one row (M7-18), until the next report.
test.use({ locale: 'zh-CN', timezoneId: 'Asia/Kuala_Lumpur' })

// Monday 30 November, the morning the report for 23 to 29 November arrives.
const MONDAY = new Date('2026-11-30T09:00:00+08:00')
const NEXT_MONDAY = new Date('2026-12-07T09:00:00+08:00')

const facts = {
  workouts: { value: 3, unit: 'workouts' },
  workouts_prev: { value: 1, unit: 'workouts' },
  logged_days: { value: 5, unit: 'days' },
  on_target_days: { value: 2, unit: 'days' },
  protein_target: { value: 130, unit: 'g' },
  weight_change: { value: 0.3, unit: 'kgDelta' },
}

function stored(weekStart: string, weekEnd: string, withText: boolean) {
  const at = MONDAY.toISOString()
  const text = {
    summary:
      '完成 {workouts}，前一周是 {workouts_prev}；{logged_days} 里有 {on_target_days} 达标。',
    next: '训练日把蛋白吃到 {protein_target}。',
  }
  return {
    id: uuidv7(MONDAY.getTime() + (withText ? 0 : 1)),
    userId: 'user',
    createdAt: at,
    updatedAt: at,
    deletedAt: null,
    weekStart,
    snapshot: { weekStart, weekEnd, phase: 'bulk', zones: { chest: 'target' }, facts },
    report: withText ? { zh: text, en: text } : null,
    model: withText ? 'claude-haiku-5-5' : null,
    promptVersion: withText ? 1 : null,
  }
}

async function open(page: Page) {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
}

// Rows written straight into IndexedDB are read on the next load.
async function seed(page: Page, rows: unknown[]) {
  await put(page, { weeklySummaries: rows })
  await page.reload()
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
}

const reportRow = (page: Page) => page.getByRole('button', { name: /^上周总结/ })
const reportSheet = (page: Page) => page.getByRole('dialog', { name: /^上周总结/ })

test('last week’s report shows its figures and the filled-in text', async ({ page }) => {
  await page.clock.setFixedTime(MONDAY)
  await open(page)
  // A report of an earlier week is not shown.
  await seed(page, [
    stored('2026-11-23', '2026-11-29', true),
    stored('2026-11-16', '2026-11-22', false),
  ])
  await expect(reportRow(page)).toHaveCount(1)
  await expect(reportRow(page)).toContainText('3 次训练 · 2/5 天饮食达标 · +0.3 kg')
  await reportRow(page).click()
  const card = reportSheet(page)
  await expect(card.getByText('11月23日–11月29日', { exact: true })).toBeVisible()
  await expect(card.getByText('2/5', { exact: true })).toBeVisible()
  await expect(card.getByText('+0.3', { exact: true })).toBeVisible()
  const text = card.getByTestId('weekly-text')
  await expect(text.getByText('AI', { exact: true })).toBeVisible()
  await expect(
    text.getByText('完成 3 次训练，前一周是 1 次训练；5 天 里有 2 天 达标。'),
  ).toBeVisible()
  await expect(text.getByText('训练日把蛋白吃到 130 g。')).toBeVisible()
})

test('a report without text shows the figures alone', async ({ page }) => {
  await page.clock.setFixedTime(MONDAY)
  await open(page)
  await seed(page, [stored('2026-11-23', '2026-11-29', false)])
  await reportRow(page).click()
  await expect(reportSheet(page).getByText('2/5', { exact: true })).toBeVisible()
  await expect(reportSheet(page).getByTestId('weekly-text')).toHaveCount(0)
})

// M5-09: the server writes no text for a lighter week, and the line needs no AI access.
test('a lighter week says its fewer sets were the plan, on Today and among past reports', async ({
  page,
}) => {
  await page.clock.setFixedTime(MONDAY)
  await open(page)
  const at = MONDAY.toISOString()
  const row = { userId: 'user', createdAt: at, updatedAt: at, deletedAt: null }
  await put(page, {
    lighterWeeks: [
      { ...row, id: uuidv7(MONDAY.getTime() + 2), startsOn: '2026-11-23', endsOn: '2026-11-29' },
    ],
    workouts: [
      {
        ...row,
        id: uuidv7(MONDAY.getTime() + 3),
        startedAt: '2026-11-25T02:00:00.000Z',
        endedAt: '2026-11-25T03:00:00.000Z',
        localDate: '2026-11-25',
        planDayId: null,
        note: null,
        restStartedAt: null,
        restEndsAt: null,
      },
    ],
  })
  await seed(page, [
    stored('2026-11-23', '2026-11-29', false),
    stored('2026-11-16', '2026-11-22', true),
  ])
  await reportRow(page).click()
  await expect(reportSheet(page).getByText(/^这是轻松周，组数变少是计划好的/)).toBeVisible()
  await reportSheet(page).getByRole('link', { name: '以前的总结' }).click()
  await expect(page.getByTestId('lighter-week')).toHaveCount(1)
  await expect(page.getByTestId('weekly-text')).toHaveCount(1)
})

test('the next report replaces the last one on Monday', async ({ page }) => {
  await page.clock.setFixedTime(MONDAY)
  await open(page)
  await seed(page, [
    stored('2026-11-23', '2026-11-29', true),
    stored('2026-11-30', '2026-12-06', false),
  ])
  await reportRow(page).click()
  await expect(reportSheet(page)).toContainText('11月23日–11月29日')

  await page.clock.setFixedTime(NEXT_MONDAY)
  await page.reload()
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
  await reportRow(page).click()
  await expect(reportSheet(page)).toContainText('11月30日–12月6日')
})

// M5-08: a report that has left Today is still on the page of past reports.
const month = (page: Page, name: string) => page.getByRole('region', { name })

test('a report gone from Today is found again from Progress, newest first', async ({ page }) => {
  await page.clock.setFixedTime(NEXT_MONDAY)
  await open(page)
  await seed(page, [
    stored('2026-10-26', '2026-11-01', false),
    stored('2026-11-23', '2026-11-29', true),
    stored('2026-11-16', '2026-11-22', false),
  ])
  await expect(reportRow(page)).toHaveCount(0)
  await page.getByRole('link', { name: /^进度/ }).click()
  await page.getByRole('link', { name: /^每周总结/ }).click()
  await expect(page).toHaveURL(/\/progress\/reports$/)
  await expect(page.getByRole('heading', { level: 3 })).toHaveText([
    '11月23日–11月29日',
    '11月16日–11月22日',
    '10月26日–11月1日',
  ])
  await expect(month(page, '2026年10月').getByRole('listitem')).toHaveCount(1)
  const reports = month(page, '2026年11月').getByRole('listitem')
  await expect(reports).toHaveCount(2)
  await expect(reports.first().getByText('2/5', { exact: true })).toBeVisible()
  await expect(reports.first().getByText('训练日把蛋白吃到 130 g。')).toBeVisible()
  await expect(reports.last().getByTestId('weekly-text')).toHaveCount(0)
})

test('last week’s report on Today leads to the earlier ones and back', async ({ page }) => {
  await page.clock.setFixedTime(MONDAY)
  await open(page)
  await seed(page, [
    stored('2026-11-23', '2026-11-29', true),
    stored('2026-11-16', '2026-11-22', false),
  ])
  await reportRow(page).click()
  await reportSheet(page).getByRole('link', { name: '以前的总结' }).click()
  await expect(page.getByRole('heading', { name: '每周总结', level: 1 })).toBeVisible()
  await expect(month(page, '2026年11月').getByRole('listitem')).toHaveCount(2)
  await page.getByRole('link', { name: '返回' }).click()
  await expect(reportRow(page)).toBeVisible()
})

test('before the first report the page says what it needs, one step at a time', async ({
  page,
}) => {
  await page.clock.setFixedTime(MONDAY)
  await page.goto('/progress/reports')
  await expect(page.getByText(/^登录后，每周一早上会总结上一周/)).toBeVisible()

  await put(page, {
    settings: [
      {
        key: 'authSession',
        value: JSON.stringify({
          userId: 'user',
          email: 'e2e@example.com',
          accessToken: tokenFor('user', []),
          accessExpiresAt: '2099-01-01T00:00:00.000Z',
          refreshToken: 'refresh',
        }),
      },
    ],
  })
  await page.reload()
  await expect(page.getByText(/^先设好每日蛋白质和热量目标/)).toBeVisible()
  await page.getByRole('link', { name: '去设目标' }).click()
  await expect(page).toHaveURL(/\/food$/)

  const at = MONDAY.toISOString()
  await put(page, {
    profiles: [
      {
        id: uuidv7(MONDAY.getTime()),
        userId: 'user',
        createdAt: at,
        updatedAt: at,
        deletedAt: null,
        proteinMode: 'fixed',
        proteinValue: 130,
        kcalTarget: 2800,
        sex: null,
        birthYear: null,
        heightCm: null,
        activityLevel: null,
        phase: null,
        timeZone: 'Asia/Kuala_Lumpur',
        kcalTargetSetAt: at,
      },
    ],
  })
  await page.goto('/progress/reports')
  await expect(page.getByText(/12月7日周一就有第一份。$/)).toBeVisible()
})
