import { expect, type Page, test } from '@playwright/test'

import { dataLoaded, trackReads } from './loaded.ts'

// Where the lines break on the sample's pages (M7-81): a line never starts with
// a separator, and what belongs in one row stays in one.

async function openSample(page: Page) {
  await trackReads(page)
  await page.goto('/')
  await page.getByRole('button', { name: /^(看示例数据|Load sample data)$/ }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
  await dataLoaded(page)
}

// The text around each separator that stands on a lower line than the text before it.
function separatorsAtLineStart(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const found: string[] = []
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    const topOf = (node: Node, index: number) => {
      const range = document.createRange()
      range.setStart(node, index)
      range.setEnd(node, index + 1)
      return range.getBoundingClientRect().top
    }
    while (texts.nextNode()) {
      const node = texts.currentNode
      const text = node.nodeValue ?? ''
      for (let at = text.indexOf('·', 2); at !== -1; at = text.indexOf('·', at + 1)) {
        if (topOf(node, at) > topOf(node, at - 2) + 4) found.push(text.slice(at - 12, at + 12))
      }
    }
    return found
  })
}

for (const { locale, width } of [
  { locale: 'en-US', width: 360 },
  { locale: 'zh-CN', width: 390 },
]) {
  test.describe(locale, () => {
    test.use({ locale, viewport: { width, height: 844 } })

    test('no line starts with a separator', async ({ page }) => {
      await openSample(page)
      const broken: Record<string, string[]> = {}
      for (const path of [
        '/',
        '/workout',
        '/workout/templates',
        '/food',
        '/food/add',
        '/progress',
        '/progress/weight',
        '/progress/journey',
      ]) {
        await page.goto(path)
        await dataLoaded(page)
        const here = await separatorsAtLineStart(page)
        if (here.length > 0) broken[path] = here
      }
      expect(broken).toEqual({})
    })
  })
}

test.describe('rows that stay together', () => {
  test.use({ locale: 'en-US', viewport: { width: 390, height: 844 } })

  test('three sets of a past workout share a row with the button that adds one', async ({
    page,
  }) => {
    await openSample(page)
    await page.goto('/workout/history')
    await dataLoaded(page)
    await page.locator('main a[href^="/workout/past"]').first().click()
    const lists = page.locator('main ol').filter({ has: page.getByRole('button') })
    await expect(lists.first()).toBeVisible()
    const rows = await lists.evaluateAll((elements) =>
      elements.map((list) => ({
        items: list.children.length,
        rows: new Set(
          [...list.children].map((item) => Math.round(item.getBoundingClientRect().top)),
        ).size,
      })),
    )
    expect(rows.some(({ items }) => items === 4)).toBe(true)
    for (const each of rows) expect(each.rows).toBe(1)
  })

  test('the figures of every strength row stand beside the name', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 844 })
    await openSample(page)
    await page.goto('/progress/journey')
    await dataLoaded(page)
    const row = page.getByRole('link', { name: /^Dumbbell shoulder press/ })
    const name = await row.getByText('Dumbbell shoulder press').boundingBox()
    const figures = await row.getByText(/→/).boundingBox()
    if (name === null || figures === null) throw new Error('the row is not drawn')
    expect(figures.x).toBeGreaterThan(name.x + name.width)
    expect(figures.y).toBeLessThan(name.y + name.height)
  })
})
