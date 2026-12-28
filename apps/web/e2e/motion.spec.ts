import { expect, type Locator, test } from '@playwright/test'

import { eachFrame, places } from './frames.ts'

// Controls move the same way everywhere ("Motion" in docs/design-system.md).
test.use({ reducedMotion: 'no-preference', locale: 'zh-CN' })

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '看示例数据' }).click()
  await expect(page.getByRole('button', { name: /^上周总结/ })).toBeVisible()
})

const leftOf = (element: Locator) => element.evaluate((node) => node.getBoundingClientRect().left)

// Its spring ran only when the row changed between open and closed, so a row
// moved a little and let go stayed there, half off its place (L-130).
test('a meal row moved a little and let go returns to its place', async ({ page }) => {
  await page.getByRole('link', { name: '饮食', exact: true }).click()
  // Today's card has a "手动添加" link too, so wait for the tab itself first.
  await expect(page).toHaveURL(/\/food\/?$/)
  await expect(page.getByRole('link', { name: '手动添加' })).toBeVisible()
  // Today's meals stay under the earlier day's heading until that day is read,
  // so a row found before they leave may be one of them.
  const todays = await page.evaluateHandle(() => document.querySelector('main ol > li'))
  await page.getByRole('button', { name: '前一天' }).click()
  await page.waitForFunction((row) => row?.isConnected !== true, todays)
  const meal = page.getByRole('main').getByRole('listitem').filter({ hasText: 'kcal' }).first()
  const row = meal.getByRole('button').first()
  await row.scrollIntoViewIfNeeded()
  const before = await leftOf(row)
  const box = await row.boundingBox()
  if (box === null) throw new Error('no row')

  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  await page.mouse.move(x, y)
  await page.mouse.down()
  for (let moved = 4; moved <= 20; moved += 4) await page.mouse.move(x - moved, y)
  await expect.poll(() => leftOf(row)).toBeLessThan(before - 10)
  // Held still, so letting go is no flick.
  await page.waitForTimeout(200)
  await page.mouse.up()
  await expect.poll(() => leftOf(row)).toBeCloseTo(before, 0)
})

test('the ground of the picked segment slides under the next one', async ({ page }) => {
  await page.goto('/progress/weight')
  const thumb = page.locator('[data-segment-thumb]').first()
  const segments = page.getByRole('group').filter({ has: thumb }).getByRole('button')
  await expect(segments).toHaveCount(3)

  const slides = page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        document.addEventListener('transitionrun', (event) => {
          if (event.target instanceof Element && event.target.matches('[data-segment-thumb]'))
            resolve(event.propertyName)
        })
      }),
  )
  for (const segment of await segments.all()) {
    await segment.click()
    await expect.poll(async () => (await leftOf(thumb)) - (await leftOf(segment))).toBeCloseTo(0, 0)
    const [ground, target] = [await thumb.boundingBox(), await segment.boundingBox()]
    expect(ground?.width).toBeCloseTo(target?.width ?? 0, 0)
  }
  expect(await slides).toBe('transform')
})

// The decimals left at once, so 47.5 read 47 before it rolled to 50 (M7-71).
test('digits glide to their place when decimals go', async ({ page }) => {
  await page.goto('/workout')
  await page.getByRole('button', { name: /^开始「/ }).click()
  const weight = page.getByRole('textbox', { name: '第 1 组重量' })
  await weight.fill('47.5')
  await weight.press('Enter')
  const more = page.getByRole('button', { name: '第 1 组加重量' })
  const first = 'input[aria-label="第 1 组重量"] ~ .num > span > span:first-child'
  const frames = await eachFrame(page, { selector: first }, () => more.click())
  await expect(weight).toHaveValue('50')
  expect(places(frames, 'left').length).toBeGreaterThan(2)
})

// The old chart left at once and the new one faded in from nothing (M7-72).
test('a chart over another range fades in over the one before it', async ({ page }) => {
  await page.goto('/progress/weight')
  const chart = page.getByRole('main').locator('section svg[role="img"]').first()
  await expect(chart).toBeVisible()
  const year = page.getByRole('main').getByRole('group').first().getByRole('button').last()

  const inks = page.evaluate(
    () =>
      new Promise<number[]>((resolve) => {
        const seen: number[] = []
        const until = performance.now() + 700
        const look = () => {
          let ink = 0
          for (const svg of document.querySelectorAll('main section svg[role="img"]')) {
            let opacity = 1
            for (let at: Element | null = svg; at !== null; at = at.parentElement)
              opacity *= Number(getComputedStyle(at).opacity)
            ink += opacity
          }
          seen.push(ink)
          if (performance.now() < until) requestAnimationFrame(look)
          else resolve(seen)
        }
        look()
      }),
  )
  await year.click()
  // It read 0 before the fix. The two fades start a frame apart, so a busy
  // machine with frames of 70 ms sees two thirds of one chart (issue #542).
  expect(Math.min(...(await inks))).toBeGreaterThan(0.5)
  await expect(chart).toHaveCount(1)
})
