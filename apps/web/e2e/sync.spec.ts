import { spawn, type ChildProcess } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'

import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test'

import {
  pullResponseSchema,
  pushRequestSchema,
  SYNC_VERSION,
  SYNC_VERSION_HEADER,
  TOKEN_HEADER,
  tokenHeaderValue,
} from '@gainframe/shared'

import { z } from 'zod'

import { deviceMatrix } from './devices.ts'
import { DAY_MS, put, signInAs, tokenFor } from './seed.ts'
import { createSiteServer } from './site-server.ts'

// ROADMAP M7-05: sync between two devices of one account, through the real API
// on a real Postgres. The page is the `sync` build (sign-in configured, see
// scripts/build-sync.ts) behind a server that forwards `/api/*` to the API,
// as CloudFront does. Cognito's hosted pages are out of reach, so the session
// is set directly (`signInAs`); the sign-in itself stays an iPhone check.
test.use({ locale: 'zh-CN' })

// The API's log line that names its port (apps/api/src/e2e/sync-server.ts).
const listeningSchema = z.object({ msg: z.literal('api listening'), port: z.number() })

const databaseUrl = process.env.DATABASE_URL
if (databaseUrl === undefined && process.env.CI) {
  throw new Error('DATABASE_URL is required in CI: the sync spec needs the API database')
}
test.skip(databaseUrl === undefined, 'needs DATABASE_URL (pnpm db:up, then db:migrate)')

let api: ChildProcess
let origin: string
let closeSite: () => Promise<void>

test.beforeAll(async () => {
  if (databaseUrl === undefined) return
  if (!existsSync(join(import.meta.dirname, '../out-sync'))) {
    throw new Error('out-sync is missing: run `pnpm --filter @gainframe/web build:sync` first')
  }
  api = spawn('node', [join(import.meta.dirname, '../../api/src/e2e/sync-server.ts')], {
    env: { ...process.env, DATABASE_URL: databaseUrl },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  if (api.stdout === null) throw new Error('no API output')
  const lines = createInterface({ input: api.stdout })
  const port = await new Promise<number>((resolve, reject) => {
    api.once('exit', () => {
      reject(new Error('the API process stopped before it listened'))
    })
    lines.on('line', (line) => {
      const listening = listeningSchema.safeParse(JSON.parse(line))
      if (listening.success) resolve(listening.data.port)
    })
  })
  const site = createSiteServer({ build: 'sync', apiPort: port })
  await new Promise<void>((resolve) => site.listen(0, resolve))
  const address = site.address()
  if (address === null || typeof address === 'string') throw new Error('no port')
  origin = `http://localhost:${String(address.port)}`
  closeSite = async () => {
    site.closeAllConnections()
    await new Promise((resolve) => site.close(resolve))
  }
})

test.afterAll(async () => {
  if (databaseUrl === undefined) return
  await closeSite()
  api.kill()
})

// A second device: its own context, so it has its own IndexedDB.
async function device(browser: Browser, info: TestInfo, userId: string): Promise<Page> {
  const emulated = deviceMatrix.find((candidate) => candidate.name === info.project.name)
  if (emulated === undefined) throw new Error(`no device named ${info.project.name}`)
  const context = await browser.newContext({
    ...emulated.descriptor,
    viewport: emulated.viewport,
    locale: 'zh-CN',
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  })
  const page = await context.newPage()
  await page.goto(`${origin}/`)
  await signInAs(page, [], userId)
  return page
}

// The rows the server holds for a user, to wait for a push before another
// device signs in.
async function serverTables(userId: string): Promise<string[]> {
  const response = await fetch(`${origin}/api/sync/pull?cursor=0`, {
    headers: {
      [TOKEN_HEADER]: tokenHeaderValue(tokenFor(userId, [])),
      [SYNC_VERSION_HEADER]: String(SYNC_VERSION),
    },
  })
  return pullResponseSchema.parse(await response.json()).rows.map(({ table }) => table)
}

async function weigh(page: Page, step: '加 0.1 公斤' | '减 0.1 公斤') {
  const card = page.locator('section').filter({ has: page.getByRole('heading', { name: '体重' }) })
  await card.getByRole('button', { name: /^记体重|^修改/ }).click()
  const sheet = page.getByRole('dialog', { name: '记体重' })
  await sheet.getByRole('button', { name: step }).click()
  await sheet.getByRole('button', { name: /^记下 / }).click()
  await expect(sheet).toBeHidden()
}

function weightCard(page: Page) {
  return page.locator('section').filter({ has: page.getByRole('heading', { name: '体重' }) })
}

test('a weigh-in on one device reaches the same account on another, and not another account', async ({
  browser,
}, info) => {
  // Three devices sign in and wait on pushes; a slow runner needs more than 30 s.
  test.setTimeout(90_000)
  const user = `e2e-${randomUUID()}`
  const first = await device(browser, info, user)
  await weigh(first, '加 0.1 公斤')
  await expect(weightCard(first)).toContainText('65.1kg')

  await expect.poll(() => serverTables(user)).toContain('bodyMetrics')

  // The second device downloads the account when it signs in.
  const second = await device(browser, info, user)
  await expect(weightCard(second)).toContainText('65.1kg')

  // Someone else's account does not see it.
  const stranger = await device(browser, info, `e2e-${randomUUID()}`)
  await expect(weightCard(stranger)).toContainText('每天起床后称一次')

  // A correction on the second device returns to the first when it comes back
  // to the foreground.
  await weigh(second, '减 0.1 公斤')
  await expect(weightCard(second)).toContainText('65.0kg')
  await expect
    .poll(async () => {
      await first.evaluate(() => window.dispatchEvent(new Event('online')))
      return weightCard(first).innerText()
    })
    .toContain('65.0')
})

// ROADMAP M2-13: a refused row is named as not backed up, and once it is due
// again and accepted, the account holds it.
test('a refused weigh-in stays named until a later backup takes it', async ({ browser }, info) => {
  test.setTimeout(60_000)
  const user = `e2e-${randomUUID()}`
  const page = await device(browser, info, user)
  const refuse = { status: 'rejected', reason: 'invalid', issues: ['weightKg'] }
  await page.route('**/api/sync/push', async (route) => {
    const { rows } = pushRequestSchema.parse(route.request().postDataJSON())
    await route.fulfill({ json: { results: rows.map(() => refuse) } })
  })
  await weigh(page, '加 0.1 公斤')
  await expect(page.locator('[data-backup-state="refused"]')).toBeVisible()
  await page.goto(`${origin}/settings/data`)
  await expect(page.getByTestId('backup-hint')).toContainText(/还有 \d+ 条改动没备份/)
  await expect(page.getByText('账号没有收下它们', { exact: false })).toBeVisible()
  expect(await serverTables(user)).not.toContain('bodyMetrics')

  await page.unroute('**/api/sync/push')
  const refused = await page.evaluate(
    () =>
      new Promise<unknown[]>((resolve) => {
        const open = indexedDB.open('gainframe')
        open.onsuccess = () => {
          const all = open.result.transaction('refusedRows').objectStore('refusedRows').getAll()
          all.onsuccess = () => {
            open.result.close()
            resolve(all.result)
          }
        }
      }),
  )
  const refusedAt = new Date(Date.now() - DAY_MS).toISOString()
  await put(page, { refusedRows: refused.map((row) => Object.assign({}, row, { refusedAt })) })
  await page.reload()
  await expect(page.getByTestId('backup-hint')).toContainText('记录已备份在账号里')
  expect(await serverTables(user)).toContain('bodyMetrics')
})

// ROADMAP M2-15 and M2-17: an account with no room, or paused by the owner, keeps
// the changes on the phone, and Today says so and leads to the export.
for (const { reason, state, title } of [
  { reason: 'account_full', state: 'full', title: '备份空间满了' },
  { reason: 'account_paused', state: 'paused', title: '备份暂停了' },
]) {
  test(`a ${state} account says so on Today and keeps the records on the phone`, async ({
    browser,
  }, info) => {
    const page = await device(browser, info, `e2e-${randomUUID()}`)
    const refuse = { status: 'rejected', reason, issues: ['id'] }
    await page.route('**/api/sync/push', async (route) => {
      const { rows } = pushRequestSchema.parse(route.request().postDataJSON())
      await route.fulfill({ json: { results: rows.map(() => refuse) } })
    })
    await weigh(page, '加 0.1 公斤')
    await expect(page.locator(`[data-backup-state="${state}"]`)).toBeVisible()
    await expect(page.getByText(title)).toBeVisible()
    await expect(weightCard(page)).toContainText('65.1kg')
    await page.getByRole('link', { name: '去导出' }).click()
    await expect(page).toHaveURL(/\/settings\/data/)
    await expect(page.getByTestId('backup-hint')).toContainText(/还有 \d+ 条改动没备份/)
  })
}

// ROADMAP M7-49: a device whose session expired keeps its account's records, so
// another account cannot take them over. Cognito's token endpoint is out of
// reach here (the CSP allows its own domain only), so the other account's
// sign-in arrives as the session the page keeps across its reload.
test('another account cannot sign in over an expired one', async ({ browser }, info) => {
  const page = await device(browser, info, `e2e-${randomUUID()}`)
  const session = {
    accessToken: 'access',
    accessExpiresAt: '2026-01-01T00:00:00.000Z',
    refreshToken: 'refresh',
    method: 'email',
  }
  const owner = { ...session, userId: 'e2e-owner', email: 'owner@example.com', expired: true }
  const other = { ...session, userId: 'e2e-other', email: 'other@example.com', expired: false }
  await put(page, { settings: [{ key: 'authSession', value: JSON.stringify(owner) }] })
  await page.evaluate((finished) => {
    const stash = { session: finished, savedAt: Date.now(), reloadedAt: null }
    localStorage.setItem('gainframe.sign-in.finished', JSON.stringify(stash))
  }, other)
  await page.goto(`${origin}/settings/sign-in`)

  await expect(page.locator('main').getByRole('alert')).toContainText('owner@example.com')
  await expect(page.getByRole('button', { name: '用邮箱继续' })).toBeEnabled()
  await page.goto(`${origin}/settings/account`)
  await expect(page.getByText('owner@example.com')).toBeVisible()
})

test('a failed text estimate offers one way to send it again', async ({ browser }, info) => {
  const page = await device(browser, info, `e2e-${randomUUID()}`)
  await page.route('**/api/food/estimate-text', (route) => route.fulfill({ status: 500 }))
  await page.goto(`${origin}/food/describe`)
  const text = page.getByRole('textbox', { name: '吃了什么？' })
  await text.fill('一碗云吞面')
  await page.getByRole('button', { name: '估算', exact: true }).click()

  const retry = page.getByRole('button', { name: '重试' })
  const again = page.getByRole('button', { name: '重新估算' })
  await expect(retry).toBeVisible()
  await expect(again).toHaveCount(0)

  // A changed description is estimated afresh, so the old one is not offered.
  await text.fill('一碗云吞面加蛋')
  await expect(again).toBeVisible()
  await expect(retry).toHaveCount(0)
})

// ROADMAP M3-17: answering a question estimates the description again, which
// must not drop a food the user had added, also when that call fails first.
test('a food added to a text estimate stays when a question is answered', async ({
  browser,
}, info) => {
  const page = await device(browser, info, `e2e-${randomUUID()}`)
  const estimate = (questions: { question: string; options: string[] }[], grams: number) => ({
    dishName: null,
    questions,
    assumptions: null,
    items: [
      {
        name: '云吞面',
        entryId: null,
        grams,
        proteinG: 20,
        kcal: 400,
        nutrients: 'model',
        confidence: 'medium',
        alternativeIds: [],
        raw: {
          seen: '云吞面',
          entryId: null,
          grams,
          confidence: 'medium',
          alternativeIds: [],
          proteinPer100G: 5,
          kcalPer100G: 100,
        },
      },
    ],
    model: 'fake',
    promptVersion: 4,
  })
  const unavailable = {
    error: { code: 'ai_unavailable', message: 'unavailable', requestId: 'e2e' },
  }
  // The answered call finds the AI unavailable; sent again, it answers.
  const replies = [
    estimate([{ question: '多大一碗？', options: ['小碗', '大碗'] }], 400),
    null,
    estimate([], 550),
  ]
  await page.route('**/api/food/estimate-text', (route) => {
    const reply = replies.shift()
    return reply
      ? route.fulfill({ json: reply })
      : route.fulfill({ status: 503, json: unavailable })
  })
  await page.goto(`${origin}/food/describe`)
  await page.getByRole('textbox', { name: '吃了什么？' }).fill('一碗云吞面')
  await page.getByRole('button', { name: '估算', exact: true }).click()
  await page.getByRole('button', { name: '加一样食物' }).click()
  const sheet = page.getByRole('dialog', { name: '加一样食物' })
  await sheet.getByRole('searchbox', { name: '搜索食物' }).fill('烤鸡胸肉')
  await sheet
    .getByRole('button', { name: /烤鸡胸肉/ })
    .first()
    .click()
  await expect(sheet).toBeHidden()

  await page.getByRole('button', { name: '大碗' }).click()
  await page.getByRole('button', { name: '按回答更新估算' }).click()
  await expect(page.getByText('AI 服务暂时用不了')).toBeVisible()
  await page.getByRole('button', { name: '重新估算' }).click()
  await expect(page.getByRole('textbox', { name: /云吞面/ })).toHaveValue('550')
  await expect(page.getByRole('button', { name: '去掉烤鸡胸肉' })).toBeVisible()
})

// ROADMAP M6-09: a request goes to the real API, which keeps it. The e2e API
// lets nobody use AI, so asking opens nothing.
test('AI is asked for on the Food tab, and the request stays', async ({ browser }, info) => {
  test.setTimeout(60_000)
  const page = await device(browser, info, `e2e-${randomUUID()}`)
  await page.goto(`${origin}/food`)
  await page.getByRole('button', { name: 'AI 拍照 · 需申请' }).click()
  const sheet = page.getByRole('dialog', { name: 'AI 功能' })

  // A lost connection says so, and the same button tries again.
  await page.route('**/api/ai-access', (route) => route.abort())
  await sheet.getByRole('button', { name: '申请使用' }).click()
  await expect(sheet.getByRole('alert')).toContainText('申请没发出去')
  await page.unroute('**/api/ai-access')

  await sheet.getByRole('button', { name: '申请使用' }).click()
  await expect(sheet.getByRole('status')).toContainText('已申请')
  await sheet.getByRole('button', { name: '关闭' }).click()
  await expect(page.getByRole('button', { name: 'AI 拍照 · 已申请' })).toBeVisible()

  await page.goto(`${origin}/coach`)
  await expect(page.getByRole('status')).toContainText('已申请')
})

// The owner's yes needs no new sign-in: the token of this session has no group.
test('AI opens once the server says so, with the same sign-in', async ({ browser }, info) => {
  const page = await device(browser, info, `e2e-${randomUUID()}`)
  await page.goto(`${origin}/food`)
  await expect(page.getByRole('button', { name: 'AI 拍照 · 需申请' })).toBeVisible()
  let state = 'allowed'
  await page.route('**/api/ai-access', (route) => route.fulfill({ json: { state } }))
  await page.reload()
  await expect(page.getByLabel('拍照')).toBeEnabled()
  state = 'none'
  await page.reload()
  await expect(page.getByRole('button', { name: 'AI 拍照 · 需申请' })).toBeVisible()
})
