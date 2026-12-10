import { expect, type Page, test } from '@playwright/test'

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

async function recordMoves(page: Page) {
  await page.addInitScript((sampleMs: number) => {
    const moves: { card: string; from: number; to: number }[] = []
    const tops = new Map<Element, number>()
    Object.assign(window, { cardMoves: moves })
    const sample = () => {
      const cards = document.querySelectorAll(
        'main > *, main > .contents > *, main .wide-column > *',
      )
      for (const card of cards) {
        const { top, height } = card.getBoundingClientRect()
        if (height === 0 || getComputedStyle(card).visibility !== 'visible') continue
        const before = tops.get(card)
        if (before !== undefined && Math.abs(before - top) > 1) {
          moves.push({ card: card.outerHTML.slice(0, 120), from: before, to: top })
        }
        tops.set(card, top)
      }
      if (performance.now() < sampleMs) requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
  }, SAMPLE_MS)
}

async function movesAfterLoad(page: Page): Promise<Move[]> {
  await page.waitForFunction((sampleMs) => performance.now() > sampleMs, SAMPLE_MS)
  return page.evaluate(() => (window as unknown as { cardMoves: Move[] }).cardMoves)
}

test('Today and Progress show their cards in place on an empty device', async ({ page }) => {
  await recordMoves(page)
  await page.goto('/')
  await expect(page.getByRole('region', { name: '第一次用？先看看示例' })).toBeVisible()
  await expect(page.getByText('还没有完成的训练。')).toBeVisible()
  expect(await movesAfterLoad(page)).toEqual([])

  await page.goto('/progress')
  await expect(page.getByRole('heading', { name: '进度', level: 1 })).toBeVisible()
  expect(await movesAfterLoad(page)).toEqual([])
})

test('Today and Progress show their cards in place with eight weeks of data', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: '看示例数据' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()

  await recordMoves(page)
  await page.reload()
  await expect(page.getByRole('heading', { name: /^上周总结/ })).toBeVisible()
  expect(await movesAfterLoad(page)).toEqual([])

  await page.goto('/progress')
  await expect(page.getByRole('heading', { name: '进度', level: 1 })).toBeVisible()
  expect(await movesAfterLoad(page)).toEqual([])
})
