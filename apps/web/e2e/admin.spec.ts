import { expect, type Page, test } from '@playwright/test'

// The owner's page (ROADMAP M2-20, ADR-0013). Cognito and the admin API are out
// of reach here, so a session is stored as sign-in leaves it and the answers of
// `/api/admin/*` are given by the test.
test.use({ locale: 'zh-CN', timezoneId: 'Asia/Kuala_Lumpur' })

const ASOF = '2026-12-28T13:42:00.000Z'
const REQUESTS = [96, 120, 88, 143, 160, 132, 98, 175, 204, 167, 189, 231, 196, 214]

const account = (id: number, email: string, more: object) => ({
  id: `00000000-0000-0000-0000-00000000000${String(id)}`,
  email,
  joinedAt: '2026-11-23T04:00:00.000Z',
  lastSeenAt: ASOF,
  storedBytes: 3_200_000,
  limitMb: 50,
  backupPaused: false,
  aiAllowed: false,
  aiRequestedAt: null,
  ai: { calls: 0, costMicroUsd: 0 },
  ...more,
})

const overview = (errorsToday = 0) => ({
  asOf: ASOF,
  days: REQUESTS.map((requests, index) => ({
    date: `2026-12-${String(15 + index)}`,
    requests,
    errors: index === REQUESTS.length - 1 ? errorsToday : 0,
  })),
  databaseBytes: 42_000_000,
  ai: { calls: 96, costMicroUsd: 320_000 },
  accounts: [
    account(1, 'wei@example.com', { aiAllowed: true, ai: { calls: 71, costMicroUsd: 240_000 } }),
    account(2, 'lin@example.com', { lastSeenAt: '2026-12-27T04:00:00.000Z' }),
    account(3, 'kumar.a.long.address@example.com', {
      storedBytes: 46_000_000,
      lastSeenAt: '2026-12-25T04:00:00.000Z',
    }),
    account(4, 'aina@example.com', { storedBytes: 0, lastSeenAt: null }),
  ],
})

async function openSignedIn(page: Page, body: object | null = overview()) {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('e2e-seeded') !== null) return
    sessionStorage.setItem('e2e-seeded', '1')
    localStorage.setItem(
      'gainframe.admin.session',
      JSON.stringify({
        accessToken: 'admin-token',
        accessExpiresAt: new Date(Date.now() + 3_600_000).toISOString(),
        refreshToken: 'admin-refresh',
      }),
    )
  })
  await page.route('**/api/admin/overview', (route) =>
    body === null
      ? route.fulfill({ status: 500, headers: { 'x-request-id': 'request-1' } })
      : route.fulfill({ json: body }),
  )
  await page.goto('/admin')
}

/** Answers the page's changes with `status` and returns what it sent. */
async function takeChanges(page: Page, status: () => number) {
  const sent: unknown[] = []
  await page.route('**/api/admin/accounts/*', async (route) => {
    const request = route.request()
    expect(request.method()).toBe('PATCH')
    expect(request.headers()).toMatchObject({ 'x-gainframe-token': 'Bearer admin-token' })
    expect(request.headers()['x-amz-content-sha256']).toMatch(/^[0-9a-f]{64}$/)
    sent.push(request.postDataJSON())
    await route.fulfill({ status: status() })
  })
  return sent
}

test('the page answers the daily look without a tap', async ({ page }) => {
  await openSignedIn(page)
  const traffic = page.getByRole('region', { name: '请求' })
  await expect(traffic).toContainText('今天的请求214次')
  await expect(traffic).toContainText('正常 · 14 天没有错误')
  await expect(page.getByRole('region', { name: '数据库' })).toContainText('免费额度 1 GB 的 4%')
  await expect(page.getByRole('region', { name: '这个月的 AI' })).toContainText('0.32')
  const users = page.getByRole('region', { name: '用户 · 4 人' })
  await expect(users.getByRole('button')).toHaveCount(4)
  await expect(users).toContainText('3 天前用过')
  await expect(users).toContainText('空间快满，46 / 50 MB')
  await expect(users).toContainText('还没有使用记录')

  await traffic.getByRole('button', { name: /231 次请求/ }).click()
  await expect(traffic).toContainText('12月26日的请求231次')
  await expect(traffic).toContainText('没有错误')
})

test('errors today are the first thing said', async ({ page }) => {
  await openSignedIn(page, overview(3))
  await expect(page.getByRole('region', { name: '请求' })).toContainText(
    '3 个错误 · 告警邮件已经发给你',
  )
})

test('an account gets AI, more space and a pause', async ({ page }) => {
  const sent = await takeChanges(page, () => 204)
  await openSignedIn(page)
  await page.getByRole('button', { name: /^lin@/ }).click()
  const sheet = page.getByRole('dialog', { name: 'lin@example.com' })

  await sheet.getByRole('switch', { name: '可以用 AI' }).click()
  await expect(sheet.getByRole('switch')).toBeChecked()
  await expect(sheet).toContainText('已打开，对方重新打开 App 就能用')
  await expect.poll(() => sent).toEqual([{ aiAllowed: true }])

  await sheet.getByRole('button', { name: '100 MB' }).click()
  await expect(sheet).toContainText('3.2 / 100 MB')
  await expect.poll(() => sent.at(-1)).toEqual({ limitMb: 100 })

  // The first tap only asks.
  await sheet.getByRole('button', { name: '暂停备份' }).click()
  expect(sent).toHaveLength(2)
  await sheet.getByRole('button', { name: '再点一次，确认暂停' }).click()
  await expect(sheet.getByRole('button', { name: '恢复备份' })).toBeVisible()
  await expect.poll(() => sent.at(-1)).toEqual({ backupPaused: true })

  await sheet.getByRole('button', { name: '关闭' }).click()
  await expect(page.getByRole('button', { name: /^lin@/ })).toContainText('备份已暂停')
})

// ROADMAP M6-09: requests stand first, and an answer takes them off the page.
test('a request for AI is approved or declined', async ({ page }) => {
  const sent = await takeChanges(page, () => 204)
  const asked = { aiRequestedAt: '2026-12-28T03:00:00.000Z' }
  await openSignedIn(page, {
    ...overview(),
    accounts: [account(1, 'wei@example.com', asked), account(2, 'lin@example.com', asked)],
  })
  await page
    .getByRole('region', { name: '申请使用 AI · 2 人' })
    .getByRole('button', { name: /^wei@/ })
    .click()
  const wei = page.getByRole('dialog', { name: 'wei@example.com' })
  await expect(wei).toContainText('12月28日申请使用 AI')
  await wei.getByRole('button', { name: '批准' }).click()
  await expect(wei.getByRole('switch', { name: '可以用 AI' })).toBeChecked()
  await expect(wei).toContainText('已打开，对方重新打开 App 就能用')
  await expect.poll(() => sent).toEqual([{ aiAllowed: true }])
  await wei.getByRole('button', { name: '关闭' }).click()

  const requests = page.getByRole('region', { name: '申请使用 AI · 1 人' })
  await requests.getByRole('button', { name: /^lin@/ }).click()
  const lin = page.getByRole('dialog', { name: 'lin@example.com' })
  await lin.getByRole('button', { name: '拒绝' }).click()
  await expect(lin.getByRole('switch', { name: '可以用 AI' })).not.toBeChecked()
  await expect.poll(() => sent.at(-1)).toEqual({ aiRequest: 'declined' })
  await expect(requests).toHaveCount(0)
})

// An email is one unbroken word: it wraps instead of pushing the button out.
test('a long email leaves the close button on the screen', async ({ page }) => {
  await openSignedIn(page)
  await page.getByRole('button', { name: /^kumar/ }).click()
  await expect(page.getByRole('dialog').getByRole('button', { name: '关闭' })).toBeInViewport({
    ratio: 1,
  })
})

test('a refused change goes back and says so', async ({ page }) => {
  let status = 500
  await takeChanges(page, () => status)
  await openSignedIn(page)
  await page.getByRole('button', { name: /^wei@/ }).click()
  const sheet = page.getByRole('dialog', { name: 'wei@example.com' })
  await sheet.getByRole('switch').click()
  await expect(sheet.getByRole('alert')).toHaveText(
    '服务器没有确认这次改动。上面是现在的设置，不对就再改一次。',
  )
  await expect(sheet.getByRole('switch')).toBeChecked()
  await expect(sheet).toContainText('这个月 71 次')

  // The session ended meanwhile: the page asks to sign in again.
  status = 401
  await sheet.getByRole('button', { name: '200 MB' }).click()
  await expect(sheet).toBeHidden()
  await expect(page.getByRole('heading', { name: '后台' })).toBeVisible()
  await expect(page.getByText('wei@example.com')).toHaveCount(0)
})

test('a change whose answer is lost shows what the server holds', async ({ page }) => {
  const body = overview()
  await openSignedIn(page, body)
  await page.route('**/api/admin/accounts/*', async (route) => {
    Object.assign(body.accounts[1] ?? {}, { limitMb: 100 })
    await route.abort()
  })
  await page.getByRole('button', { name: /^lin@/ }).click()
  const sheet = page.getByRole('dialog', { name: 'lin@example.com' })
  await sheet.getByRole('button', { name: '100 MB' }).click()
  await expect(sheet.getByRole('alert')).toBeVisible()
  await expect(sheet).toContainText('3.2 / 100 MB')

  // Another account's sheet has nothing to say about it.
  await sheet.getByRole('button', { name: '关闭' }).click()
  await page.getByRole('button', { name: /^wei@/ }).click()
  const other = page.getByRole('dialog', { name: 'wei@example.com' })
  await expect(other).toBeVisible()
  await expect(other.getByRole('alert')).toHaveCount(0)
})

test('a change made while another is on its way is sent after it', async ({ page }) => {
  await openSignedIn(page)
  const sent: unknown[] = []
  const { promise: held, resolve: answer } = Promise.withResolvers<boolean>()
  await page.route('**/api/admin/accounts/*', async (route) => {
    sent.push(route.request().postDataJSON())
    await held
    await route.fulfill({ status: 204 })
  })
  await page.getByRole('button', { name: /^lin@/ }).click()
  const sheet = page.getByRole('dialog', { name: 'lin@example.com' })
  await sheet.getByRole('switch').click()
  await sheet.getByRole('button', { name: '200 MB' }).click()
  await expect(sheet).toContainText('3.2 / 200 MB')
  expect(sent).toEqual([{ aiAllowed: true }])
  answer(true)
  await expect.poll(() => sent).toEqual([{ aiAllowed: true }, { limitMb: 200 }])
  await expect(sheet.getByRole('switch')).toBeChecked()
})

test('nothing on the page leads into the app', async ({ page }) => {
  const apart = async () => {
    await expect(page.getByRole('link')).toHaveCount(0)
    await expect(page.getByRole('navigation')).toHaveCount(0)
  }
  await openSignedIn(page)
  await expect(page.getByRole('region', { name: '请求' })).toBeVisible()
  await apart()
  await page.getByRole('button', { name: '退出' }).click()
  await expect(page.getByRole('button', { name: '退出' })).toHaveCount(0)
  await apart()
})

// bw added the page to the home screen and the icon opened the app (M2-21).
test('an icon added from the page opens the page, and from the app the app', async ({ page }) => {
  const installed = async (path: string) => {
    await page.goto(path)
    const link = page.locator('link[rel="manifest"]')
    await expect(link).toHaveCount(1)
    const response = await page.request.get((await link.getAttribute('href')) ?? '')
    const manifest: unknown = await response.json()
    const icon = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href')
    expect((await page.request.get(icon ?? '')).ok()).toBe(true)
    return { manifest, icon }
  }
  const app = await installed('/')
  expect(app.manifest).toMatchObject({ id: '/', start_url: '/', scope: '/', name: 'Gainframe' })
  const admin = await installed('/admin')
  expect(admin.manifest).toMatchObject({
    id: '/admin',
    start_url: '/admin',
    scope: '/',
    name: 'Gainframe Admin',
  })
  expect(admin.icon).not.toBe(app.icon)
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
})

test('a failed read says so and tries again', async ({ page }) => {
  await openSignedIn(page, null)
  await expect(page.getByRole('alert', { name: '现在读不到' })).toContainText(
    'API answered 500 (request-1)',
  )
  await page.route('**/api/admin/overview', (route) => route.fulfill({ json: overview() }))
  await page.getByRole('button', { name: '再试一次' }).click()
  await expect(page.getByRole('region', { name: '用户 · 4 人' })).toBeVisible()
})

// bw signed in again at every opening of the installed page (M2-24).
test('a page closed and opened again is still signed in', async ({ page, context }) => {
  await openSignedIn(page)
  await expect(page.getByRole('region', { name: '请求' })).toBeVisible()
  const again = await context.newPage()
  await page.close()
  await again.route('**/api/admin/overview', (route) => route.fulfill({ json: overview() }))
  await again.goto('/admin')
  await expect(again.getByRole('region', { name: '请求' })).toBeVisible()
})

test('signing out leaves nothing on the page or on the device', async ({ page }) => {
  await openSignedIn(page)
  await page.getByRole('button', { name: '退出' }).click()
  await expect(page.getByText('wei@example.com')).toHaveCount(0)
  await expect(page).toHaveURL(/\/admin$/)
  expect(await page.evaluate(() => localStorage.getItem('gainframe.admin.session'))).toBeNull()
  await page.reload()
  await expect(page.getByRole('heading', { name: '后台' })).toBeVisible()
  await expect(page.getByRole('region', { name: '请求' })).toHaveCount(0)
})
