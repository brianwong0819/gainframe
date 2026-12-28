import { expect, type Locator, type Page, test } from '@playwright/test'

import { eachFrame } from './frames.ts'
import { dataLoaded, trackReads } from './loaded.ts'

// Going back to a page finds it where it was left (M7-45), by the back link and
// by the browser's own back, with no frame of its top in between. History, with
// two years of log, has its own spec (`history-place.spec.ts`).
test.use({ locale: 'zh-CN' })

const byLink = (page: Page) => page.locator('[data-back-link]').click()
const byBrowser = async (page: Page) => {
  await page.goBack()
}

async function openWithSample(page: Page, path: string) {
  await trackReads(page)
  await page.goto('/')
  await page.getByRole('button', { name: '看示例数据' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
  await page.goto(path)
  await dataLoaded(page)
}

const bottomOf = (link: Locator) =>
  link.evaluate((element) => Math.round(element.getBoundingClientRect().bottom))

// Scrolls the link near the top of the screen and opens it. Returns where it stood.
async function leaveBy(page: Page, link: Locator): Promise<number> {
  await link.evaluate((element) => {
    window.scrollBy(0, element.getBoundingClientRect().top - 120)
  })
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0)
  const bottom = await bottomOf(link)
  const left = await page.evaluate(() => location.pathname)
  await link.click()
  await expect(page).not.toHaveURL((url) => url.pathname === left)
  await dataLoaded(page)
  return bottom
}

// Leaves by the link and returns, both ways.
async function leaveAndReturn(page: Page, link: Locator, title: string) {
  const left = await page.evaluate(() => location.pathname)
  for (const [way, back] of [
    ['the back link', byLink],
    ['the browser', byBrowser],
  ] as const)
    await test.step(`by ${way}`, async () => {
      const bottom = await leaveBy(page, link)
      const frames = await eachFrame(
        page,
        { selector: 'main h1, main .bg-surface, main [data-back-link]' },
        () => back(page),
      )
      await expect(page).toHaveURL((url) => url.pathname === left)
      expect(Math.abs((await bottomOf(link)) - bottom)).toBeLessThanOrEqual(1)
      const titles = frames.flat().filter(({ text }) => text === title)
      expect(titles.length).toBeGreaterThan(0)
      // Where the title stands on the screen, once the page is back: one place.
      expect(new Set(titles.map((box) => Math.round(box.bottom))).size).toBe(1)
      if (way === 'the back link')
        expect(frames.filter((boxes) => boxes.length === 0)).toHaveLength(0)
    })
}

test('Today', async ({ page }) => {
  await openWithSample(page, '/')
  await leaveAndReturn(page, page.locator('main a[href="/coach"]'), '今天')

  await test.step('a tap on the tab opens it at the top', async () => {
    await leaveBy(page, page.locator('main a[href="/coach"]'))
    await page.getByRole('navigation').getByRole('link', { name: '今天' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('今天')
    await dataLoaded(page)
    expect(await page.evaluate(() => scrollY)).toBe(0)
  })
})

test('Progress, with the list of lifts that was open', async ({ page }) => {
  await openWithSample(page, '/progress')
  await leaveAndReturn(page, page.locator('main a[href="/progress/known"]'), '进度')

  const all = page.getByRole('button', { name: /^全部练过的动作/ })
  const card = page.locator('section').filter({ has: page.getByRole('heading', { name: '力量' }) })
  await all.click()
  await expect(all).toBeHidden()
  await leaveAndReturn(page, card.locator('ul').first().getByRole('link').last(), '进度')

  await test.step('a new visit starts at the top, with the list folded', async () => {
    await byLink(page)
    await page.locator('main a[href="/progress"]').click()
    await expect(all).toBeVisible()
    expect(await page.evaluate(() => scrollY)).toBe(0)
  })
})

test('Progress, when what stands above the link has grown', async ({ page }) => {
  await openWithSample(page, '/progress')
  const link = page.locator('main a[href="/progress/known"]')
  const bottom = await leaveBy(page, link)
  await page.addStyleTag({ content: 'main h1 { margin-bottom: 90px }' })
  await byLink(page)
  await expect(link).toBeVisible()
  expect(Math.abs((await bottomOf(link)) - bottom)).toBeLessThanOrEqual(1)
})

test('Food, on the day chosen by the arrows', async ({ page }) => {
  await openWithSample(page, '/food')
  // Long enough to scroll on the tallest phone, whatever that day holds.
  await page.addStyleTag({ content: 'main { min-height: 200vh }' })
  await page.getByRole('button', { name: '前一天' }).click()
  const add = page.locator('main a[href^="/food/add#"]')
  await expect(add).toBeVisible()
  await dataLoaded(page)
  const day = await page.locator('main header').innerText()
  await leaveAndReturn(page, add, '饮食')
  await expect(page.locator('main header')).toHaveText(day.replaceAll('\n', ''))
})
