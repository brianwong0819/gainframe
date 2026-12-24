import { expect, type Page, test } from '@playwright/test'

import { put, putPlan, uuidv7 } from './seed'

// ROADMAP M1-25: a plan day ended with less than half of its sets done is
// offered again, and its summary states how far it got.
test.use({ locale: 'zh-CN' })

const BENCH = '00000000-0000-7000-8000-000000000001'
const ROW = '00000000-0000-7000-8000-000000000011'

// A plan of 推 (two exercises of three sets) and 拉 (nothing yet).
async function seedPlan(page: Page) {
  await page.goto('/workout')
  await expect(page.getByRole('button', { name: '开始训练' })).toBeVisible()
  await putPlan(page, '推', [BENCH, ROW], 3)
  const at = Date.parse('2026-11-01T01:00:00Z')
  const instant = new Date(at).toISOString()
  const planId = await page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        const open = indexedDB.open('gainframe')
        open.onsuccess = () => {
          const read = open.result.transaction('plans').objectStore('plans').getAll()
          read.onsuccess = () => {
            open.result.close()
            resolve((read.result as { id: string }[])[0]?.id ?? '')
          }
        }
      }),
  )
  const row = { userId: null, deletedAt: null, createdAt: instant, updatedAt: instant }
  await put(page, { planDays: [{ ...row, id: uuidv7(at), planId, name: '拉', position: 1 }] })
  await page.reload()
}

// Starts 推 on the Workout tab, does the first `sets` of the bench press at
// 60 kg and ends the workout.
async function train(page: Page, sets: number) {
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

test('a plan day ended after one set is offered again, with the other day in reach', async ({
  page,
}) => {
  await seedPlan(page)
  await train(page, 1)
  const figures = page.getByRole('definition')
  await expect(figures.nth(0)).toHaveText('480 kg')
  await expect(figures.nth(2)).toHaveText('1 / 6')

  const reason = page.getByText('上次只做了 1/6 组，这次还是练这天')
  await page.goto('/')
  await expect(page.getByRole('button', { name: '开始「推」' })).toBeVisible()
  await expect(reason).toBeVisible()

  await page.goto('/workout')
  await expect(page.getByText('第 1/2 天 · 我的计划')).toBeVisible()
  await expect(reason).toBeVisible()
  await page.getByRole('button', { name: '换一天' }).click()
  await expect(page.getByRole('dialog').getByRole('button', { name: /^拉/ })).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: '关闭' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()

  // Half of the sets: the plan moves on, and nothing is compared with the
  // workout cut short.
  await train(page, 3)
  await expect(figures.nth(0)).toHaveText('1,440 kg')
  await expect(figures.nth(2)).toHaveText('3')
  await page.goto('/workout')
  await expect(page.getByText('第 2/2 天 · 我的计划')).toBeVisible()
  await expect(page.getByText('这次还是练这天')).toHaveCount(0)
})
