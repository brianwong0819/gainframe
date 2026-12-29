import { expect, test } from '@playwright/test'

import { delayScripts } from './loaded.ts'
import { put, signInAs, uuidv7 } from './seed.ts'

test.use({ locale: 'zh-CN' })

// ROADMAP M6-04: the coach page below Today. This build has no API, so a
// question asked here ends with the sign-in line; the answers themselves are
// seeded as the app stores them (unit tests in src/features/coach cover the
// stream).

test('the coach is greyed out without AI access, and its page takes the request', async ({
  page,
}) => {
  await page.goto('/')
  await signInAs(page, [])
  const row = page.getByRole('link', { name: /^教练/ })
  await expect(row).toContainText('需要开通，点开申请')
  await row.click()
  await expect(page).toHaveURL(/\/coach\/?$/)
  await expect(page.getByText(/^AI 会回答这里的问题/)).toBeVisible()
  await expect(page.getByRole('button', { name: '申请使用' })).toBeEnabled()
  await expect(page.getByRole('textbox', { name: '问题' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '我哪个动作停滞了？为什么？' })).toBeDisabled()
  await page.getByRole('link', { name: '返回' }).click()
  await expect(page).toHaveURL(/\/$/)
})

test('a suggested question is asked in one tap and kept on the page', async ({ page }) => {
  await page.goto('/coach')
  await signInAs(page, ['ai'])
  await page.getByRole('button', { name: '我最近蛋白质吃够了吗？' }).click()
  const turn = page.getByRole('article').filter({ hasText: '我最近蛋白质吃够了吗？' })
  await expect(turn.getByText('登录后才能问教练。')).toBeVisible()
  await page.reload()
  await expect(turn.getByText('登录后才能问教练。')).toBeVisible()
})

test('answers read like data, a decline uses the app line, and a cut-off answer can be asked again', async ({
  page,
}) => {
  await page.goto('/coach')
  await signInAs(page, ['ai'])
  const start = Date.parse('2026-12-07T10:00:00.000Z')
  const turn = (minute: number, values: Record<string, unknown>) => ({
    id: uuidv7(start + minute * 60_000),
    askedAt: new Date(start + minute * 60_000).toISOString(),
    reading: [],
    answer: '',
    failure: null,
    ...values,
  })
  await put(page, {
    coachTurns: [
      turn(0, {
        question: '卧推为什么停了？',
        status: 'answered',
        answer: '你的卧推最好成绩是 62.5 kg × 6。',
        reading: ['get_exercise_progress', 'get_workouts', 'get_exercise_progress'],
      }),
      turn(1, { question: '推荐一部电影？', status: 'declined' }),
      turn(2, { question: '深蹲膝盖内扣怎么办？', status: 'answering', answer: '先' }),
    ],
  })
  await page.reload()

  const answered = page.getByRole('article').filter({ hasText: '卧推为什么停了？' })
  await expect(answered.getByText('你的卧推最好成绩是 62.5 kg × 6。')).toBeVisible()
  await expect(answered.getByText('看了：动作进度 · 训练记录')).toBeVisible()
  await expect(answered.getByText('AI', { exact: true })).toBeVisible()

  const declined = page.getByRole('article').filter({ hasText: '推荐一部电影？' })
  await expect(declined.getByText('这个我答不了。我只回答训练、饮食和恢复的问题。')).toBeVisible()

  // The answer was streaming when the app closed: it is marked as failed.
  const cut = page.getByRole('article').filter({ hasText: '深蹲膝盖内扣怎么办？' })
  await expect(cut.getByText('没答完，出了点问题。')).toBeVisible()
  await cut.getByRole('button', { name: '再问一次' }).click()
  const asked = page.getByRole('article').filter({ hasText: '深蹲膝盖内扣怎么办？' })
  await expect(asked).toHaveCount(1)
  await expect(asked.getByText('登录后才能问教练。')).toBeVisible()

  await page.getByRole('button', { name: '清空' }).click()
  await page.getByRole('button', { name: '再点一次清空' }).click()
  await expect(page.getByRole('article')).toHaveCount(0)
  await expect(page.getByRole('button', { name: '下周训练该怎么调整？' })).toBeVisible()
})

// The suggested questions show only once the page has read the conversation
// and the account, so a tap as soon as one shows is never lost (L-028).
test('a suggested question tapped as soon as it shows is asked', async ({ page }) => {
  await page.goto('/coach')
  await signInAs(page, ['ai'])
  await delayScripts(page)
  await page.reload({ waitUntil: 'commit' })
  await page.getByRole('button', { name: '下周训练该怎么调整？' }).click()
  await expect(page.getByRole('article').getByText('登录后才能问教练。')).toBeVisible()
})

// bw's iPhone, keyboard open (2026-12-08): the field floated mid-screen and
// the page had scrolled the back link and header away (L-067). The page now
// follows the visual viewport: the back link stays at the top, the field ends
// on the keyboard, the conversation scrolls on its own and ends in view. The
// keyboard is stood in for by a shorter visual viewport, as in sheet.spec.ts.
test('with the keyboard open the back link stays and the field sits on the keyboard', async ({
  page,
}) => {
  await page.goto('/coach')
  await signInAs(page, ['ai'])
  const start = Date.parse('2026-12-07T10:00:00.000Z')
  await put(page, {
    coachTurns: Array.from({ length: 6 }, (_, index) => ({
      id: uuidv7(start + index * 60_000),
      askedAt: new Date(start + index * 60_000).toISOString(),
      question: `问题 ${String(index + 1)}`,
      status: 'answered',
      answer: '你的卧推最好成绩是 62.5 kg × 6，最近四周没有变化。'.repeat(4),
      reading: [],
      failure: null,
    })),
  })
  await page.reload()
  const last = page.getByRole('article').filter({ hasText: '问题 6' })
  await expect(last).toBeVisible()

  const field = page.getByRole('textbox', { name: '问题' })
  await field.click()
  const keyboardTop = await page.evaluate(() => {
    const viewport = window.visualViewport
    if (!viewport) throw new Error('no visual viewport')
    const height = Math.round(viewport.height * 0.55)
    Object.defineProperty(viewport, 'height', { get: () => height })
    viewport.dispatchEvent(new Event('resize'))
    return height
  })

  // Opened on this page, the back link reads as the page above it.
  await expect(page.getByRole('main').getByRole('link', { name: '今天' })).toBeInViewport({
    ratio: 1,
  })
  await expect(page.getByRole('heading', { name: '教练' })).toBeInViewport({ ratio: 1 })
  await expect
    .poll(async () => {
      const box = await field.boundingBox()
      return box === null ? Infinity : box.y + box.height
    })
    .toBeLessThanOrEqual(keyboardTop)
  // Right on the keyboard: no gap above it but the dock's own padding.
  const fieldBox = await field.boundingBox()
  expect(fieldBox === null ? 0 : fieldBox.y + fieldBox.height).toBeGreaterThan(keyboardTop - 40)
  await expect
    .poll(async () => {
      const box = await last.boundingBox()
      return box === null ? Infinity : box.y + box.height
    })
    .toBeLessThanOrEqual(keyboardTop)
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
})
