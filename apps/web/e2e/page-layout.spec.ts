import { expect, type Page, test } from '@playwright/test'

import { dataLoaded, trackReads } from './loaded.ts'
import { keepEstimatedPhoto } from './seed.ts'

// "Page layout" in docs/design-system.md, measured on the pages as drawn with
// the sample's eight weeks: written rules that nothing measured had drifted
// (L-123).
test.use({ locale: 'zh-CN' })

// A page that needs a row to show is reached from the page that links to it.
const routes: { path: string; link?: RegExp }[] = [
  { path: '/' },
  { path: '/workout' },
  { path: '/workout/exercises' },
  { path: '/workout/history' },
  { path: '/workout/history', link: /^\/workout\/past/ },
  { path: '/workout/plans' },
  { path: '/workout/plans', link: /^\/workout\/plan\/?#/ },
  { path: '/workout/templates' },
  { path: '/food' },
  { path: '/food/add' },
  { path: '/food/describe' },
  { path: '/food/photo' },
  { path: '/coach' },
  { path: '/progress' },
  { path: '/progress', link: /^\/progress\/exercise/ },
  { path: '/progress/weight' },
  { path: '/progress/journey' },
  { path: '/progress/known' },
  { path: '/progress/reports' },
  { path: '/progress/volume' },
  { path: '/progress/protein' },
  { path: '/settings' },
  { path: '/settings/data' },
  { path: '/settings/diagnostics' },
  { path: '/settings/weight-steps' },
]

// What breaks a rule in the open sheet, or on the page when none is open.
function faults(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const TAP = 44
    // A column of a chart takes taps over its whole height and shares the
    // chart's width with the others.
    const CHART_COLUMN = 100
    const found = new Set<string>()
    const sheet = document.querySelector('dialog[open] .sheet-panel')
    const scope = sheet ?? document.querySelector('main')
    if (scope === null) throw new Error('no page')
    const nameOf = (element: Element) =>
      (element.getAttribute('aria-label') ?? element.textContent).trim().slice(0, 30)
    const drawn = (element: Element) => {
      const box = element.getBoundingClientRect()
      return box.width > 1 && box.height > 1
    }

    // Tap targets, by asking which element a tap at each point would reach. A
    // dock may stand over the middle of a small screen, never near its top.
    const dock = sheet === null ? scope.querySelector('.screen-dock-band') : null
    for (const control of scope.querySelectorAll<HTMLElement>(
      'button, a[href], summary, input, textarea',
    )) {
      if (!drawn(control) || control.closest('.sr-only') !== null) continue
      if (getComputedStyle(control).display === 'inline') continue
      if (dock !== null) control.style.scrollMarginTop = `${String(2 * TAP)}px`
      control.scrollIntoView({
        block: dock === null ? 'center' : 'start',
        inline: 'center',
        behavior: 'instant',
      })
      const box = control.getBoundingClientRect()
      const x = box.left + box.width / 2
      const y = box.top + box.height / 2
      const takes = (dx: number, dy: number) => {
        const hit = document.elementFromPoint(x + dx, y + dy)
        return hit !== null && (control.contains(hit) || hit.closest('label')?.contains(control))
      }
      // The run of points around the middle that reach the control. It need not
      // be centred: the back link's target reaches further up than down.
      const run = (dx: number, dy: number) => {
        let length = 1
        for (const way of [-1, 1]) {
          for (let step = 1; step < TAP && takes(way * step * dx, way * step * dy); step += 1) {
            length += 1
          }
        }
        return length
      }
      if (!takes(0, 0)) {
        found.add(`"${nameOf(control)}" is covered`)
        continue
      }
      // The layer that widens a field's target must not cover its text.
      if (control.matches('input, textarea') && document.elementFromPoint(x, y) !== control) {
        found.add(`"${nameOf(control)}" does not take the caret where it is tapped`)
      }
      const [width, height] = [run(1, 0), run(0, 1)]
      // Whole pixels are sampled, so a 44 px target may count one less.
      if (height < TAP - 1 || (width < TAP - 1 && box.height < CHART_COLUMN)) {
        found.add(`"${nameOf(control)}" takes taps on ${String(width)} x ${String(height)} px`)
      }
    }

    const ground = (element: Element) => getComputedStyle(element).backgroundColor
    const cards = [...scope.querySelectorAll('.rounded-group')].filter(drawn)

    // In a sheet a card on the sheet's own colour is only text set in too far.
    if (sheet !== null) {
      for (const card of cards) {
        if (ground(card) === ground(sheet)) found.add(`"${nameOf(card)}" has the sheet's colour`)
      }
      return [...found]
    }

    // Cards that follow each other stand 8 px (one list) or 20 px apart.
    for (const card of cards) {
      const item = card.closest('li') ?? card
      const next = item.nextElementSibling
      if (next === null || !drawn(next)) continue
      if (!next.matches('.rounded-group') && next.querySelector(':scope > .rounded-group') === null)
        continue
      const gap = Math.round(next.getBoundingClientRect().top - item.getBoundingClientRect().bottom)
      if (gap !== 8 && gap !== 20) found.add(`${String(gap)} px under "${nameOf(card)}"`)
    }

    // A small heading outside a card names a group: one weight and colour, at
    // the page's edge.
    const edge = scope.querySelector('h1')?.getBoundingClientRect().left
    for (const heading of scope.querySelectorAll('h2')) {
      const style = getComputedStyle(heading)
      if (!drawn(heading) || heading.closest('.rounded-group, article') !== null) continue
      if (style.fontSize !== '13px') continue
      if (style.fontWeight !== '600') found.add(`heading "${nameOf(heading)}" is not semibold`)
      if (heading.getBoundingClientRect().left !== edge)
        found.add(`heading "${nameOf(heading)}" is not at the page's edge`)
    }
    return [...found]
  })
}

async function openSample(page: Page) {
  await trackReads(page)
  await page.goto('/')
  await page.getByRole('button', { name: '看示例数据' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
}

test('every page keeps the rules for headings, gaps and tap targets', async ({ page }) => {
  test.slow()
  await openSample(page)
  const broken: Record<string, string[]> = {}
  for (const { path, link } of routes) {
    await page.goto(path)
    await dataLoaded(page)
    let name = path
    if (link !== undefined) {
      const hrefs = await page
        .locator('main a[href]')
        .evaluateAll((links) => links.map((element) => element.getAttribute('href') ?? ''))
      const href = hrefs.find((candidate) => link.test(candidate))
      if (href === undefined) throw new Error(`${path} has no link like ${String(link)}`)
      name = href
      await page.goto(href)
      await dataLoaded(page)
    }
    await expect(page.locator('h1, main input').first()).toBeVisible()
    const here = await faults(page)
    if (here.length > 0) broken[name] = here
  }
  expect(broken).toEqual({})
})

test('the workout in progress and the sheets keep them too', async ({ page }) => {
  test.slow()
  await openSample(page)
  const broken: Record<string, string[]> = {}
  const check = async (name: string) => {
    const here = await faults(page)
    if (here.length > 0) broken[name] = here
  }
  const sheet = page.getByRole('dialog')
  // Until the panel has faded in, its lower controls may not take a tap yet.
  const opened = () => expect(sheet.locator('.sheet-panel')).toHaveCSS('opacity', '1')
  const inSheet = async (path: string, button: string | RegExp, inside?: string) => {
    await page.goto(path)
    await dataLoaded(page)
    await page.getByRole('main').getByRole('button', { name: button }).first().click()
    await opened()
    if (inside !== undefined) await sheet.getByRole('button', { name: inside }).click()
    await check(`${path} ${String(button)} ${inside ?? ''}`)
  }
  // The sample has today's weigh-in from the hour it is made at.
  const weighIn = /^(记体重|修改)$/
  await inSheet('/', weighIn)
  await inSheet('/', weighIn, '加体脂率、骨骼肌量')
  await page.goto('/progress/weight')
  await dataLoaded(page)
  await page.getByRole('button', { name: /^每次称重/ }).click()
  await expect(page.getByRole('button', { name: '看更早的' })).toBeVisible()
  await check('every weigh-in')
  await page
    .getByRole('button', { name: /周.\d+\.\dkg|周. ?\d+\.\d kg/ })
    .nth(2)
    .click()
  await opened()
  await check('an earlier weigh-in')
  await sheet.getByRole('textbox', { name: '体重（公斤）' }).fill('54')
  await sheet.getByRole('button', { name: /^记下/ }).click()
  await expect(sheet.getByRole('status')).toBeVisible()
  await check('a weight asked about')
  await inSheet('/food', '修改每日目标')
  await inSheet('/food', '修改每日目标', '帮我算')
  await inSheet('/settings', /^加到手机桌面/)
  await inSheet('/workout/templates', /^上下肢四分化/)
  await inSheet('/workout/exercises', '新建')
  await inSheet('/workout/exercises', /^杠铃卧推/)

  // The confirm screen of an estimate, reached from a kept photo.
  await page.goto('/food')
  await keepEstimatedPhoto(page, new Date())
  await page.getByRole('link', { name: /估算好了，点开确认/ }).click()
  const addFood = page.getByRole('button', { name: '加一样食物' })
  await expect(addFood).toBeVisible()
  await check('the confirm screen')
  await addFood.click()
  await opened()
  await expect(sheet.getByRole('listitem').first()).toBeVisible()
  await check('adding a food to an estimate')

  await page.goto('/workout')
  await page.getByRole('button', { name: /^开始/ }).click()
  await expect(page.getByRole('button', { name: '完成第 1 组' }).first()).toBeVisible()
  await check('the workout in progress')
  await page.getByRole('button', { name: '类型 · RPE' }).click()
  await opened()
  await check("a set's details")
  expect(broken).toEqual({})
})
