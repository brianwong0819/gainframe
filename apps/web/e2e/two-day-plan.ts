import { expect, type Page } from '@playwright/test'

import { put, putPlan, uuidv7 } from './seed'

const BENCH = '00000000-0000-7000-8000-000000000001'
const ROW = '00000000-0000-7000-8000-000000000011'

// A plan of 推 (two exercises of three sets) and 拉 (nothing yet).
export async function seedTwoDayPlan(page: Page) {
  await page.goto('/workout')
  await expect(page.getByRole('button', { name: '开始训练' })).toBeVisible()
  const planId = await putPlan(page, '推', [BENCH, ROW], 3)
  const at = Date.parse('2026-11-01T01:00:00Z')
  const instant = new Date(at).toISOString()
  const row = { userId: null, deletedAt: null, createdAt: instant, updatedAt: instant }
  await put(page, { planDays: [{ ...row, id: uuidv7(at), planId, name: '拉', position: 1 }] })
  await page.reload()
}

// Starts 推 on the Workout tab, does the first `sets` of the bench press at
// 60 kg and ends the workout.
export async function train(page: Page, sets: number) {
  await page.getByRole('button', { name: '开始「推」' }).click()
  const weight = page.getByRole('textbox', { name: '第 1 组重量' })
  await weight.fill('60')
  await weight.press('Enter')
  await expect(weight).toHaveValue('60')
  for (let n = 1; n <= sets; n += 1) {
    const done = page.getByRole('main').getByRole('button', { name: `完成第 ${String(n)} 组` })
    await done.last().click()
    await page
      .getByRole('dialog', { name: '组间休息' })
      .getByRole('button', { name: '开始下一组' })
      .click()
    await expect(page.getByRole('dialog')).toBeHidden()
  }
  await page.getByRole('button', { name: '结束训练' }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: '结束', exact: true }).click()
  await expect(page).toHaveURL(/\/workout\/summary\/?#/)
}
