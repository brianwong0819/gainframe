import { expect, type Page, test } from '@playwright/test'

import { putPlan } from './seed'

// ROADMAP M9-14: a plan's page says whether the plan trains each muscle enough,
// adds the missing sets in one tap, and leads to an exercise for a muscle the
// plan leaves out.
test.use({ locale: 'zh-CN' })

const BENCH = '00000000-0000-7000-8000-000000000001'
const ROW = '00000000-0000-7000-8000-000000000015'
const SQUAT = '00000000-0000-7000-8000-000000000043'

// A one-day plan on a new device, taken as trained three days a week.
async function openPlan(page: Page, exerciseIds: string[], sets: number) {
  await page.goto('/workout/plans')
  await expect(page.getByRole('button', { name: '新建计划' })).toBeVisible()
  await putPlan(page, '全身', exerciseIds, sets)
  await page.reload()
  await page.getByRole('link', { name: /我的计划/ }).click()
  await expect(page.getByRole('textbox', { name: '计划名称' })).toHaveValue('我的计划')
}

test('one tap brings the short muscles up and Undo takes the sets out', async ({ page }) => {
  await openPlan(page, [BENCH, ROW, SQUAT], 1)
  const card = page.getByRole('region', { name: '每周训练量' })
  await expect(card.getByText('有肌群偏少')).toBeVisible()
  await expect(card.getByText(/胸\s3\s组/)).toBeVisible()
  await expect(card.getByText('还不知道你一周练几天，先按 3 天算。')).toBeVisible()
  const change = card.getByText('1 → 2 组')
  await expect(change).toHaveCount(3)

  await card.getByRole('button', { name: '写进计划' }).click()
  await expect(page.getByText('计划已加 3 组', { exact: true })).toBeVisible()
  await expect(change).toHaveCount(0)
  await expect(card.getByText(/胸\s\d/)).toHaveCount(0)

  await page.getByRole('button', { name: '撤销' }).click()
  await expect(change).toHaveCount(3)
})

test('a muscle the plan leaves out leads to its exercises and back', async ({ page }) => {
  await openPlan(page, [BENCH, SQUAT], 3)
  const card = page.getByRole('region', { name: '每周训练量' })
  await card.getByRole('link', { name: '找背动作' }).click()
  await expect(page).toHaveURL(/\/workout\/exercises\/?#back$/)
  await page.locator('[data-back-link]').click()
  await expect(page).toHaveURL(/\/workout\/plan\/?#/)

  await card.getByRole('button', { name: '看每个肌群' }).click()
  await expect(card.getByText('间接练到的组按半组算。')).toBeVisible()
})

test('a plan without exercises says nothing of its volume', async ({ page }) => {
  await page.goto('/workout/plans')
  await page.getByRole('button', { name: '新建计划' }).click()
  await expect(page.getByText('这一天还没有动作。')).toBeVisible()
  await expect(page.getByRole('region', { name: '每周训练量' })).toHaveCount(0)
})
