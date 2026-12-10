import { expect, test } from '@playwright/test'

// The sample data (M7-01): an empty, signed-out device offers it on Today; one
// tap fills the app with eight weeks, the notice says so, and two taps on its
// clear button return the device to a first launch.
test.use({ locale: 'zh-CN' })

test('the sample loads from an empty Today and clears back to it', async ({ page }) => {
  await page.goto('/')
  const offer = page.getByRole('region', { name: '第一次用？先看看示例' })
  await expect(offer).toBeVisible()
  await offer.getByRole('button', { name: '看示例数据' }).click()

  const notice = page.getByTestId('demo-notice')
  await expect(notice).toBeVisible()
  await expect(offer).toBeHidden()
  await expect(page.getByRole('heading', { name: /^上周总结/ })).toBeVisible()
  await expect(page.getByText('还没有完成的训练。')).toBeHidden()

  await notice.getByRole('button', { name: '清空示例，开始自己用' }).click()
  await notice.getByRole('button', { name: '再点一次清空' }).click()
  await expect(offer).toBeVisible()
  await expect(page.getByText('还没有完成的训练。')).toBeVisible()
})

test('the offer stays away once dismissed', async ({ page }) => {
  await page.goto('/')
  const offer = page.getByRole('region', { name: '第一次用？先看看示例' })
  await offer.getByRole('button', { name: '不用了' }).click()
  await expect(offer).toBeHidden()
  await page.reload()
  await expect(page.getByText('还没有完成的训练。')).toBeVisible()
  await expect(offer).toBeHidden()
})
