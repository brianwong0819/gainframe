import { expect, type Page, test } from '@playwright/test'

import { dataLoaded, trackReads } from './loaded.ts'
import { pages } from './pages.ts'

// ROADMAP M7-22: the screens were laid out in Chinese, whose words are shorter.
// In English on the narrowest phone, a label or verdict may take two lines at
// most and no figure may be cut. Names may be cut, and paragraphs may wrap.
test.use({ locale: 'en-GB' })

// The longest text that counts as a label; a longer one is a sentence.
const LABEL_LENGTH = 40

// The app uses the phone's own font, which no test machine has: CI falls back
// to DejaVu Sans, 6% wider than Inter, which a cloud container may have (L-115).
// The check names a font that both have. It is 7% narrower than Inter, so the
// screen is made as much narrower.
const FONT = 'Liberation Sans'
const SPARE_PX = 24

// What does not fit on the page as it is now.
async function misfits(page: Page): Promise<string[]> {
  return page.evaluate((labelLength) => {
    // What hides the text that runs out of it; a list that scrolls hides none.
    const clipOf = (element: Element): Element | null => {
      for (let each: Element | null = element; each !== null; each = each.parentElement) {
        const { overflowX, display } = getComputedStyle(each)
        if (overflowX === 'auto' || overflowX === 'scroll') return null
        if (overflowX === 'hidden' && display !== 'inline') return each
      }
      return null
    }
    // The lines a text takes on the screen: pieces whose middles are at one
    // height, without those a clamped name hides.
    const linesOf = (element: Element) => {
      const middles: number[] = []
      const texts = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
      while (texts.nextNode()) {
        const parent = texts.currentNode.parentElement
        const bottom = (parent && clipOf(parent)?.getBoundingClientRect().bottom) ?? Infinity
        const range = document.createRange()
        range.selectNodeContents(texts.currentNode)
        for (const { top, width, height } of range.getClientRects()) {
          if (width > 0 && top + height / 2 <= bottom) middles.push(top + height / 2)
        }
      }
      return middles
        .toSorted((a, b) => a - b)
        .filter((middle, index, all) => middle - (all[index - 1] ?? -Infinity) > 8).length
    }
    const found = new Set<string>()
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) {
      const node = walker.currentNode
      const text = node.textContent?.trim() ?? ''
      let block = node.parentElement
      if (text === '' || block?.checkVisibility() !== true) continue
      if (block.closest('.sr-only') !== null) continue
      const clip = clipOf(block)?.getBoundingClientRect()
      if (clip !== undefined) {
        for (const { index } of (node.textContent ?? '').matchAll(/\d/g)) {
          const range = document.createRange()
          // A tall digit's box may pass a tight line, so its middle decides downwards.
          range.setStart(node, index)
          range.setEnd(node, index + 1)
          const { right, top, height } = range.getBoundingClientRect()
          if (right > clip.right + 1 || top + height / 2 > clip.bottom)
            found.add(`figure cut: ${text}`)
        }
      }
      while (getComputedStyle(block).display === 'inline' && block.parentElement !== null) {
        block = block.parentElement
      }
      const whole = block.textContent.trim()
      const isLabel = whole.length <= labelLength && block.tagName !== 'H1'
      const isVerdict = block.closest('[data-verdict]') !== null
      if ((isLabel || isVerdict) && linesOf(block) > 2) found.add(`over two lines: ${whole}`)
    }
    return [...found]
  }, LABEL_LENGTH)
}

test('labels, verdicts and figures fit in English', async ({ page, viewport }) => {
  test.skip(viewport?.width !== 360, 'only the narrowest device decides')
  test.slow()
  await page.setViewportSize({ width: 360 - SPARE_PX, height: 780 })
  await trackReads(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Load sample data' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()

  const check = async (name: string) => {
    await page.addStyleTag({ content: `:root { --font-ui: '${FONT}' }` })
    await dataLoaded(page)
    // Polled, since a figure is clipped while it rolls into place.
    await expect.soft.poll(() => misfits(page), { message: name }).toEqual([])
  }
  // These need a row named in the address, so a link or a button opens them below.
  const opened = ['past-workout', 'plan', 'exercise-progress', 'workout-session', 'workout-summary']
  for (const { name, path } of pages) {
    if (path.startsWith('/dev/') || opened.includes(name)) continue
    await page.goto(path)
    await check(name)
  }
  for (const [name, from, href] of [
    ['past-workout', '/workout/history', '/workout/past'],
    ['plan', '/workout/plans', '/workout/plan#'],
    ['exercise-progress', '/progress', '/progress/exercise'],
  ] as const) {
    await page.goto(from)
    await page.locator(`a[href^="${href}"]`).first().click()
    await expect(page).toHaveURL(new RegExp(href))
    await check(name)
    if (name === 'plan') {
      const title = page.getByRole('textbox', { name: 'Plan name' })
      expect(
        await title.evaluate((field) => field.scrollWidth - field.clientWidth),
        'the plan title is cut',
      ).toBe(0)
    }
  }

  await page.goto('/workout')
  await page.getByRole('button', { name: /^Start “/ }).click()
  await expect(page).toHaveURL(/\/workout\/session/)
  await check('workout-session')
  await page.getByRole('button', { name: 'Complete set 1', exact: true }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: 'Start next set' }).click()
  await page.getByRole('button', { name: 'Finish workout' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Finish', exact: true }).click()
  await expect(page).toHaveURL(/\/workout\/summary/)
  await check('workout-summary')
})
