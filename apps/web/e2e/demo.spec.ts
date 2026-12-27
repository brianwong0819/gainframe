import { expect, test } from '@playwright/test'

// The sample data (M7-01): an empty, signed-out device welcomes the user on
// Today with the intro page and the sample (M7-11); one tap fills the app with
// eight weeks, the notice says so, and two taps on its clear button return the
// device to a first launch.
test.use({ locale: 'zh-CN' })

test('the sample loads from an empty Today and clears back to it', async ({ page }) => {
  await page.goto('/')
  const offer = page.getByRole('region', { name: '第一次用积肌？' })
  await expect(offer).toBeVisible()
  await offer.getByRole('button', { name: '看示例数据' }).click()

  const notice = page.getByTestId('demo-notice')
  await expect(notice).toBeVisible()
  await expect(offer).toBeHidden()
  await expect(page.getByRole('button', { name: /^上周总结/ })).toBeVisible()
  await expect(page.getByText('还没有完成的训练。')).toBeHidden()

  await notice.getByRole('button', { name: '清空示例，开始自己用' }).click()
  await notice.getByRole('button', { name: '再点一次清空' }).click()
  await expect(offer).toBeVisible()
  await expect(page.getByText('还没有完成的训练。')).toBeVisible()
})

// The sample's bench press is flat for weeks (L-123): both pages that lead to
// its advice show it without a tap, though eleven other lifts are rising.
test("the sample's stalled lift is seen on Today and leads the strength card", async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '看示例数据' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
  await expect(page.getByText(/^杠铃卧推 \d 周没涨$/)).toBeVisible()

  await page.goto('/progress')
  const first = page.getByRole('link', { name: / 的力量变化：/ }).first()
  // The row's name carries its figures too (M7-30).
  await expect(first).toHaveAccessibleName(/^杠铃卧推 的力量变化：[\d.]+ kg，\d 周没涨$/)
  await expect(first.getByText(/^\d 周没涨$/)).toBeVisible()
})

test('the offer stays away once dismissed', async ({ page }) => {
  await page.goto('/')
  const offer = page.getByRole('region', { name: '第一次用积肌？' })
  await offer.getByRole('button', { name: '不用了' }).click()
  await expect(offer).toBeHidden()
  await page.reload()
  await expect(page.getByText('还没有完成的训练。')).toBeVisible()
  await expect(offer).toBeHidden()
})

test('the welcome opens the intro page, whose back link returns to Today', async ({ page }) => {
  await page.goto('/')
  const offer = page.getByRole('region', { name: '第一次用积肌？' })
  await offer.getByRole('link', { name: '看看积肌能做什么' }).click()
  await expect(page).toHaveURL(/\/about$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^练了什么，/)
  await page.getByRole('link', { name: '返回' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(offer).toBeVisible()
})
