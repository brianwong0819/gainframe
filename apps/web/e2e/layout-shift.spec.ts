import { expect, type Page, test } from '@playwright/test'

import { keepSets } from './complete-set'
import { keepEstimatedPhoto, putPlan } from './seed'

// Today's and Progress's cards read Dexie one by one; shown as each read
// returned, they pushed each other down by a cumulative layout shift of 0.48
// (Today, empty device) and 0.16 (Progress) (Lighthouse and the Layout
// Instability API, 2026-12-10, M7-06).
// WebKit has no layout-shift entries, so the test samples every card's
// position each frame while the page loads and lists any visible card that
// moved.
test.use({ locale: 'zh-CN' })

const SAMPLE_MS = 4000

interface Move {
  card: string
  from: number
  to: number
}

const CARDS = 'main > *, main section, main > .contents > *, main .wide-column > *'

// Runs in the page: samples the elements of `selector` for `sampleMs` from now.
function sampleCards({ sampleMs, selector }: { sampleMs: number; selector: string }) {
  const moves: { card: string; from: number; to: number }[] = []
  const tops = new Map<Element, number>()
  const until = performance.now() + sampleMs
  Object.assign(window, { cardMoves: moves, cardMovesUntil: until })
  const sample = () => {
    const cards = document.querySelectorAll(selector)
    for (const card of cards) {
      const { top: onScreen, height } = card.getBoundingClientRect()
      // Scrolling moves no card in the page (the workout scrolls to its set
      // on a small phone); a dock stays where it is on the screen.
      const top = card.closest('.screen-dock, .screen-dock-band') ? onScreen : onScreen + scrollY
      if (height === 0 || getComputedStyle(card).visibility !== 'visible') continue
      const before = tops.get(card)
      if (before !== undefined && Math.abs(before - top) > 1) {
        moves.push({ card: card.outerHTML.slice(0, 120), from: before, to: top })
      }
      tops.set(card, top)
    }
    if (performance.now() < until) requestAnimationFrame(sample)
  }
  requestAnimationFrame(sample)
}

/** Samples the cards from the start of every page load that follows. */
async function recordMoves(page: Page, selector = CARDS) {
  await page.addInitScript(sampleCards, { sampleMs: SAMPLE_MS, selector })
}

async function movesAfterLoad(page: Page): Promise<Move[]> {
  await page.waitForFunction(
    () => performance.now() > (window as unknown as { cardMovesUntil: number }).cardMovesUntil,
  )
  return page.evaluate(() => (window as unknown as { cardMoves: Move[] }).cardMoves)
}

test('Today and Progress show their cards in place on an empty device', async ({ page }) => {
  await recordMoves(page)
  await page.goto('/')
  await expect(page.getByRole('region', { name: '第一次用积肌？' })).toBeVisible()
  await expect(page.getByText('还没有完成的训练。')).toBeVisible()
  expect(await movesAfterLoad(page)).toEqual([])

  await page.goto('/progress')
  await expect(page.getByRole('heading', { name: '进度', level: 1 })).toBeVisible()
  expect(await movesAfterLoad(page)).toEqual([])
})

test('Today and Progress show their cards in place with eight weeks of data', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '看示例数据' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()

  await recordMoves(page)
  await page.reload()
  await expect(page.getByRole('button', { name: /^上周总结/ })).toBeVisible()
  expect(await movesAfterLoad(page)).toEqual([])

  await page.goto('/progress')
  await expect(page.getByRole('heading', { name: '进度', level: 1 })).toBeVisible()
  expect(await movesAfterLoad(page)).toEqual([])

  await page.goto('/progress/exercise#00000000-0000-7000-8000-000000000001')
  await expect(page.getByRole('heading', { name: '和力量举选手比' })).toBeVisible()
  expect(await movesAfterLoad(page)).toEqual([])
})

// Every card of Today reads the sample as it lands, and the rows moved three
// times within half a second of the tap (L-114).
test('Today shows its cards in place once the sample is loaded', async ({ page }) => {
  await page.goto('/')
  const load = page.getByRole('button', { name: '看示例数据' })
  await expect(load).toBeVisible()
  await page.evaluate(sampleCards, { sampleMs: SAMPLE_MS, selector: CARDS })
  await load.click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
  await expect(page.getByRole('button', { name: /^上周总结/ })).toBeVisible()
  expect(await movesAfterLoad(page)).toEqual([])
})

// The usual foods are read last and pushed the entry buttons down 101 px, about
// 70 ms after they appeared, so a tap could miss them (L-121).
test('the Food tab shows its cards and entry buttons in place', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '看示例数据' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()

  await recordMoves(page)
  await page.goto('/food')
  await expect(page.getByRole('heading', { name: '常吃' })).toBeVisible()
  await expect(page.getByRole('link', { name: '手动添加' })).toBeVisible()
  expect(await movesAfterLoad(page)).toEqual([])
})

// The volume card has its own read and stands above the plan's days (M9-14).
test('a plan shows its volume card and days in place', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '看示例数据' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
  await page.goto('/workout/plans')
  await page.getByRole('link', { name: /天循环/ }).click()
  await expect(page).toHaveURL(/\/workout\/plan\/?#/)

  await recordMoves(page)
  await page.reload()
  await expect(page.getByRole('region', { name: '每周训练量' })).toBeVisible()
  expect(await movesAfterLoad(page)).toEqual([])
})

// The first workout reaches a milestone, whose line is read last: it pushed the
// summary's "完成" down 70 px between a tap's press and release (L-076).
test('a finished workout shows its summary and buttons in place', async ({ page }) => {
  await page.goto('/workout')
  await page.getByRole('button', { name: '开始训练' }).click()
  await page.getByRole('button', { name: '添加动作' }).click()
  await page.getByRole('searchbox').fill('杠铃卧推')
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^杠铃卧推/ })
    .click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await keepSets(page, 1)
  await page.getByRole('main').getByRole('button', { name: '完成第 1 组' }).last().click()
  await expect(page.getByRole('button', { name: '取消完成第 1 组' })).toBeVisible()
  await page.getByRole('button', { name: '结束训练' }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: '结束', exact: true }).click()
  await expect(page).toHaveURL(/\/workout\/summary\/?#/)
  await expect(page.getByRole('link', { name: /^这次达成的里程碑/ })).toBeVisible()

  await recordMoves(page)
  await page.reload()
  await expect(page.getByRole('link', { name: '完成', exact: true })).toBeVisible()
  expect(await movesAfterLoad(page)).toEqual([])

  await page.goto('/workout/history')
  await page.getByRole('main').getByRole('listitem').getByRole('link').click()
  await expect(page).toHaveURL(/\/workout\/past\/?#/)
  await page.reload()
  await expect(page.getByRole('button', { name: '删除这次训练' })).toBeVisible()
  expect(await movesAfterLoad(page)).toEqual([])
})

// The plan day's names are read after the workout, and their line pushed every
// exercise down 8 px a frame after the page appeared (L-113).
test('the workout in progress shows its exercises in place', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
  await putPlan(page, '推', ['00000000-0000-7000-8000-000000000001'], 3)
  // Dexie does not see rows written straight into IndexedDB until the page loads again.
  await page.goto('/workout')
  await page.getByRole('button', { name: '开始「推」' }).click()
  await expect(page.locator('.set-panel')).toBeVisible()

  await recordMoves(page)
  await page.reload()
  await expect(page.getByText('我的计划')).toBeVisible()
  expect(await movesAfterLoad(page)).toEqual([])
})

// Opening an exercise closes the longer card above it, which would pull the
// tapped row up the page (M1-22).
test('an exercise opens where its row was tapped', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
  const ids = Array.from(
    { length: 8 },
    (_, n) => `00000000-0000-7000-8000-00000000000${String(n + 1)}`,
  )
  await putPlan(page, '推', ids, 3)
  // Dexie does not see rows written straight into IndexedDB until the page loads again.
  await page.goto('/workout')
  await page.getByRole('button', { name: '开始「推」' }).click()
  await expect(page.locator('.set-panel')).toBeVisible()

  const card = page.locator('[data-block]').nth(4)
  const top = () => card.evaluate((element) => element.getBoundingClientRect().top)
  await card.evaluate((element) => {
    window.scrollBy(0, element.getBoundingClientRect().top - 60)
  })
  const before = await top()
  await card.getByRole('button').click()
  await expect(card.getByRole('list')).toBeVisible()
  expect(Math.abs((await top()) - before)).toBeLessThanOrEqual(1)
})

// The line on today's protein is read after the estimate and pushed the items
// and "加一样食物" down 26 px, so a tap on it could miss (M7-33).
test('the confirm screen of an estimate shows its figures and items in place', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '看示例数据' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
  await page.goto('/food')
  await keepEstimatedPhoto(page, new Date())

  // The screen is one card, so its rows are sampled: the items and "加一样食物".
  await recordMoves(page, 'main li')
  await page.goto('/food/photo#01960000-0000-7000-8000-0000000000aa')
  await expect(page.getByRole('button', { name: '加一样食物' })).toBeVisible()
  expect(await movesAfterLoad(page)).toEqual([])
})
