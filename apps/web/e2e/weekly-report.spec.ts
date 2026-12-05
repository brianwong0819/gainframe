import { expect, type Page, test } from '@playwright/test'

import { put, uuidv7 } from './seed'

// ROADMAP M5-06: last week's report, stored by the server's Monday job and
// pulled to the device, shows on Today with its figures and the model's text
// filled in from the snapshot; dismissing it hides it until next Monday.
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

const reportCard = (page: Page) =>
  page.locator('section').filter({ has: page.getByRole('heading', { name: /^上周总结/ }) })

test('last week’s report shows its figures and the filled-in text', async ({ page }) => {
  await page.clock.setFixedTime(MONDAY)
  await open(page)
  // A report of an earlier week is not shown.
  await seed(page, [
    stored('2026-11-23', '2026-11-29', true),
    stored('2026-11-16', '2026-11-22', false),
  ])
  const card = reportCard(page)
  await expect(card).toHaveCount(1)
  await expect(card.getByRole('heading', { name: '上周总结 · 11月23日–11月29日' })).toBeVisible()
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
  await expect(reportCard(page).getByText('2/5', { exact: true })).toBeVisible()
  await expect(reportCard(page).getByTestId('weekly-text')).toHaveCount(0)
})

test('a dismissal hides the report until next Monday', async ({ page }) => {
  await page.clock.setFixedTime(MONDAY)
  await open(page)
  await seed(page, [
    stored('2026-11-23', '2026-11-29', true),
    stored('2026-11-30', '2026-12-06', false),
  ])
  await reportCard(page).getByRole('button', { name: '收起到下周' }).click()
  await expect(reportCard(page)).toHaveCount(0)

  await page.clock.setFixedTime(NEXT_MONDAY)
  await page.reload()
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
  await expect(
    reportCard(page).getByRole('heading', { name: '上周总结 · 11月30日–12月6日' }),
  ).toBeVisible()
})
