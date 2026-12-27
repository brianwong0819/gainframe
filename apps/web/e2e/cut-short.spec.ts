import { expect, test } from '@playwright/test'

import { seedTwoDayPlan, train } from './two-day-plan'

// ROADMAP M1-25: a plan day ended with less than half of its sets done is
// offered again, and its summary states how far it got.
test.use({ locale: 'zh-CN' })

test('a plan day ended after one set is offered again, with the other day in reach', async ({
  page,
}) => {
  await seedTwoDayPlan(page)
  await train(page, 1)
  const figures = page.getByRole('definition')
  await expect(figures.nth(0)).toHaveText('480 kg')
  await expect(figures.nth(2)).toHaveText('1 / 6')

  const reason = page.getByText('上次只做了 1/6 组，这次还是练这天')
  await page.goto('/')
  await expect(page.getByRole('button', { name: '开始「推」' })).toBeVisible()
  await expect(reason).toBeVisible()
  // Not done yet, so the row does not say so (M1-31).
  await expect(page.getByText('练完了')).toHaveCount(0)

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
