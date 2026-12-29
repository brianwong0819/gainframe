import { expect, test } from '@playwright/test'

import { put, signInAs } from './seed.ts'

// ROADMAP M6-09: a user without AI sees that it exists and what to do next. The
// request itself needs an API, so it is tested in sync.spec.ts.
test.use({ locale: 'zh-CN' })

test('signed out, the photo button explains AI and leads to the sign-in', async ({ page }) => {
  await page.goto('/food')
  await expect(page.getByRole('link', { name: '手动添加' })).toBeVisible()
  await page.getByRole('button', { name: 'AI 拍照 · 需申请' }).click()
  const sheet = page.getByRole('dialog', { name: 'AI 功能' })
  await expect(sheet.getByRole('listitem')).toHaveCount(4)
  await sheet.getByRole('button', { name: '关闭' }).click()
  await expect(sheet).toBeHidden()

  await page.getByRole('button', { name: 'AI 拍照 · 需申请' }).click()
  await sheet.getByRole('link', { name: '登录' }).click()
  await expect(page).toHaveURL(/\/settings\/sign-in\/?$/)
})

test('the manual screen says nothing about AI', async ({ page }) => {
  await page.goto('/food')
  await signInAs(page, [])
  await page.getByRole('link', { name: '手动添加' }).click()
  await expect(page.getByRole('searchbox')).toBeVisible()
  await expect(page.getByRole('button', { name: /写一句话来记/ })).toHaveCount(0)
})

test('a declined request says when to ask again', async ({ page }) => {
  await page.goto('/')
  await signInAs(page, [])
  const access = { state: 'declined', askAgainAt: '2027-01-28T04:00:00.000Z' }
  const value = JSON.stringify({ userId: 'e2e-user', access })
  await put(page, { settings: [{ key: 'aiAccess', value }] })
  await page.goto('/')
  const row = page.getByRole('link', { name: /^教练/ })
  await expect(row).toContainText('还没开通')
  await row.click()
  await expect(page.getByRole('status')).toContainText('1月28日起可以再申请')
  await expect(page.getByRole('button', { name: '申请使用' })).toHaveCount(0)
})
