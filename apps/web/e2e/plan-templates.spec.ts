import { expect, test } from '@playwright/test'

// Ready-made plans (ROADMAP M1-15): a template's detail shows who it suits and
// its days, and "use this plan" copies it into a new current plan. The test
// runs in Chinese, the language the static export renders.
test.use({ locale: 'zh-CN' })

test('a template from the Workout tab becomes the current plan', async ({ page }) => {
  await page.goto('/workout')
  await page.getByRole('link', { name: '还没有计划？从现成的模板里挑一个' }).click()
  await expect(page).toHaveURL(/\/workout\/templates\/?$/)
  await expect(page.getByRole('heading', { name: '推拉腿', exact: true })).toBeVisible()

  await page.getByRole('button', { name: /^上下肢四分化/ }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('适合谁')).toBeVisible()
  await expect(dialog.getByRole('heading', { name: '下肢 B' })).toBeVisible()
  await dialog.getByRole('button', { name: '用这个计划' }).click()

  // The Workout tab offers the plan's first day; the plan itself is one tap away.
  await expect(page).toHaveURL(/\/workout\/?$/)
  await expect(page.getByRole('button', { name: '开始「上肢 A」' })).toBeVisible()
  await page.getByRole('link', { name: /^训练计划.*上下肢四分化/ }).click()
  await page.getByRole('link', { name: /^上下肢四分化/ }).click()
  await expect(page).toHaveURL(/\/workout\/plan\/?#.+$/)
  await expect(page.getByRole('textbox', { name: '计划名称' })).toHaveValue('上下肢四分化')
  await expect(page.getByText('这是当前计划')).toBeVisible()
  await expect(page.getByRole('textbox', { name: '第 4 天的名称' })).toHaveValue('下肢 B')

  await page.goto('/workout')
  await expect(page.getByRole('heading', { name: '上肢 A' })).toBeVisible()
  await expect(page.getByRole('link', { name: '还没有计划？从现成的模板里挑一个' })).toBeHidden()
})

test('the plans page offers templates next to an empty plan', async ({ page }) => {
  await page.goto('/workout/plans')
  await page.getByRole('link', { name: '从模板开始' }).click()
  await expect(page.getByRole('heading', { name: '计划模板' })).toBeVisible()
  await page.locator('[data-back-link]').click()
  await expect(page).toHaveURL(/\/workout\/plans\/?$/)
})
