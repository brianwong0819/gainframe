import { expect, test } from '@playwright/test'

// The intro page (M7-02): on an empty device its main button loads the sample
// and opens Today in one tap; once the sample is there it only opens it.
test.use({ locale: 'zh-CN' })

test('one tap on the intro page loads the sample and opens Today', async ({ page }) => {
  await page.goto('/about')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^练了什么，\s*吃了什么，/)
  await page.getByRole('button', { name: '用示例数据试试' }).first().click()

  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByTestId('demo-notice')).toBeVisible()
  await expect(page.getByRole('button', { name: /^上周总结/ })).toBeVisible()

  await page.goto('/about')
  await page.getByRole('link', { name: '打开示例' }).first().click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
})

test("the intro page's figures are the sample's own", async ({ page }) => {
  await page.goto('/about')
  const figures = page.getByRole('region', { name: '示例用户的 8 周' })
  await figures.scrollIntoViewIfNeeded()
  const values = ['56', '+2.0', '+25%']
  for (const value of values) await expect(figures.getByLabel(value)).toBeVisible()

  await page.getByRole('button', { name: '用示例数据试试' }).first().click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
  await page.goto('/progress')
  const card = page.getByRole('link', { name: /从第一天起/ })
  for (const value of values) await expect(card).toContainText(value)
})

test('Settings links to the intro page, and its back link returns', async ({ page }) => {
  await page.goto('/settings')
  await page.getByRole('link', { name: /^关于积肌/ }).click()
  await expect(page).toHaveURL(/\/about$/)
  await page.getByRole('link', { name: '返回' }).click()
  await expect(page).toHaveURL(/\/settings$/)
})

test('the intro film downloads only when it is played', async ({ page }) => {
  const film: string[] = []
  page.on('request', (sent) => {
    if (sent.url().endsWith('/about/film.mp4')) film.push(sent.url())
  })
  const poster = page.waitForResponse('**/about/film.jpg')
  await page.goto('/about')
  expect((await poster).ok()).toBe(true)
  const play = page.getByRole('button', { name: '播放介绍片' })
  await play.scrollIntoViewIfNeeded()
  await expect(play).toBeEnabled()
  expect(film).toEqual([])

  const sent = page.waitForRequest('**/about/film.mp4')
  await play.click()
  await sent
  await expect(play).toBeHidden()
  await expect(page.getByLabel(/^介绍片/)).toHaveAttribute('controls', '')
})

test('a shared link shows the pitch and a picture, and search gets the short address', async ({
  page,
  request,
}) => {
  for (const path of ['/', '/about']) {
    await page.goto(path)
    await expect(page.locator('meta[property="og:description"]')).toHaveAttribute(
      'content',
      /hard to gain.*蛋白质/,
    )
    const picture = await page.locator('meta[property="og:image"]').getAttribute('content')
    const reply = await request.get(new URL(picture ?? '').pathname)
    expect(reply.headers()['content-type']).toBe('image/jpeg')
  }
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    'https://gainframe.pages.dev/about',
  )
})
