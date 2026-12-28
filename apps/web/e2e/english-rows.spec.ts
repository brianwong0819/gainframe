import { expect, type Page, test } from '@playwright/test'

import { dataLoaded, trackReads } from './loaded.ts'

// English food names and labels are longer than the Chinese ones the screens
// were laid out in (M7-48). The font and the spare width are those of
// `english.spec.ts`, which explains them.
test.use({ locale: 'en-GB' })

const FONT = 'Liberation Sans'
const SPARE_PX = 24

test.beforeEach(async ({ page, viewport }) => {
  test.skip(viewport?.width !== 360, 'only the narrowest device decides')
  await page.setViewportSize({ width: 360 - SPARE_PX, height: 780 })
  // Noon: the sample's day fills up with its meals, and by the evening the
  // protein target is met and the card has no gap to fill (L-159).
  await page.clock.setFixedTime(new Date(2026, 11, 28, 12))
  await trackReads(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Load sample data' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
})

async function open(page: Page, path: string) {
  await page.goto(path)
  await page.addStyleTag({ content: `:root { --font-ui: '${FONT}' }` })
  await dataLoaded(page)
}

test('the add-food page gives names two lines and shows the whole save button', async ({
  page,
}) => {
  await open(page, '/food/add')
  const names = page.locator('main li button[aria-label^="How much"] > span:first-child > span')
  expect(await names.count()).toBeGreaterThan(5)
  // A name may be cut only once it has filled a second line.
  const cutEarly = await names.evaluateAll((spans) =>
    spans
      .filter((span) => {
        const line = parseFloat(getComputedStyle(span).lineHeight)
        const cut = span.scrollWidth > span.clientWidth || span.scrollHeight > span.clientHeight + 1
        return cut && span.clientHeight < line * 1.5
      })
      .map((span) => span.textContent),
  )
  expect(cutEarly).toEqual([])

  // The longest meal name, and two foods.
  await page.getByRole('button', { name: 'Breakfast', exact: true }).click()
  const more = page.getByRole('button', { name: /^Add a portion of/ })
  await more.nth(0).click()
  await more.nth(1).click()
  const save = page.getByRole('button', { name: /^Log Breakfast/ })
  await expect(save).toHaveText(/g$/)
  expect(await save.evaluate((b) => b.scrollWidth - b.clientWidth)).toBe(0)
})

test('the foods that fill the protein gap stand apart', async ({ page }) => {
  await open(page, '/')
  const rows = page.locator('ul:below(h3:text-is("Fill it with your usual")) >> nth=0')
  await expect(rows.getByRole('listitem').first()).toBeVisible()
  // Every name on two lines, whatever the sample offers today.
  await page.addStyleTag({ content: 'main li .line-clamp-2 { max-width: 12ch }' })
  // From the last line of one row's text to the name of the next.
  const gaps = await rows.evaluate((list) => {
    const texts = [...list.children].map((row) => {
      const text = row.firstElementChild
      if (text === null) throw new Error('a row without text')
      return text.getBoundingClientRect()
    })
    return texts.slice(1).map((text, i) => text.top - (texts[i]?.bottom ?? 0))
  })
  expect(gaps.length).toBeGreaterThan(0)
  for (const gap of gaps) expect(gap).toBeGreaterThanOrEqual(8)
})
