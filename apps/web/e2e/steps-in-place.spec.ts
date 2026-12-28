import { expect, type Page, test } from '@playwright/test'

import { eachFrame, places, SETTLED_MS } from './frames.ts'
import { dataLoaded, trackReads } from './loaded.ts'

// Faults that lasted 50 to 300 ms after a tap, which no picture of a page at
// rest shows: found by filming every flow (ROADMAP M7-35, L-134). Each test
// samples the page in every frame while it takes the step. The tests run in
// Chinese, the language the export renders.
test.use({ locale: 'zh-CN' })

async function loadSample(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: '看示例数据' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
}

async function startWorkout(page: Page) {
  await loadSample(page)
  await page.goto('/workout')
  await page.getByRole('button', { name: /^开始「/ }).click()
  await expect(page).toHaveURL(/\/workout\/session\/?$/)
  await expect(page.getByRole('button', { name: /^每边/ })).toContainText('杆 20')
}

const tab = (page: Page, name: string) =>
  page.getByRole('navigation').getByRole('link', { name, exact: true })

test('a digit that rolls away stays in its place when decimals come or go', async ({ page }) => {
  await startWorkout(page)
  const number = 'input[aria-label="第 1 组重量"] ~ .num > span'
  const weight = page.getByRole('textbox', { name: '第 1 组重量' })
  // Two steps of 2.5: one brings decimals, the other takes them away.
  for (let step = 0; step < 2; step += 1) {
    const before = await weight.inputValue()
    const after = String(Number(before) + 2.5)
    const frames = await eachFrame(page, { selector: `${number} > span > span` }, () =>
      page.getByRole('button', { name: '第 1 组加重量' }).click(),
    )
    await expect(weight).toHaveValue(after)
    const columns = frames.map((boxes) => new Set(boxes.map(({ left }) => left)).size)
    expect([...new Set(columns)].toSorted()).toEqual([before.length, after.length].toSorted())
  }
})

test('warm-ups added from a later set never turn the panel to the first set', async ({ page }) => {
  await startWorkout(page)
  await page.getByRole('button', { name: '加一组' }).click()
  await expect(page.getByText('组 4/4')).toBeVisible()
  const frames = await eachFrame(page, { selector: 'p', text: '杠铃深蹲 · ' }, () =>
    page.getByRole('button', { name: /组热身$/ }).click(),
  )
  const titles = [...new Set(frames.flat().map(({ text }) => text))]
  expect(titles).toEqual(['杠铃深蹲 · 组 4/4', '杠铃深蹲 · 热身 1/2'])
})

test('the page never shows under the bottom edge of an opening sheet', async ({ page }) => {
  await startWorkout(page)
  const frames = await eachFrame(page, { selector: 'dialog[open] .sheet-panel' }, () =>
    page.getByRole('button', { name: '杠铃深蹲 的选项' }).click(),
  )
  const [ground, height] = await page
    .getByRole('dialog')
    .locator('.sheet-panel')
    .evaluate((panel) => [getComputedStyle(panel).boxShadow, innerHeight] as const)
  // The spring lifts the panel; its ground, a shadow, goes on that far below.
  const lifted = height - Math.min(...frames.flat().map(({ bottom }) => bottom))
  expect(ground).toMatch(/ 0px 40px 0px 0px$/)
  expect(lifted).toBeLessThan(40)
})

test('one set follows another without a moment of an unset bar', async ({ page }) => {
  await startWorkout(page)
  const frames = await eachFrame(page, { selector: 'main button', text: '每边' }, () =>
    page.getByRole('button', { name: '完成第 1 组' }).first().click(),
  )
  expect(new Set(frames.flat().map(({ text }) => text)).size).toBe(1)
  expect(frames.flat()[0]?.text).toContain('杆 20')
})

test('a finished exercise shows the set that is the record', async ({ page }) => {
  await startWorkout(page)
  const weight = page.getByRole('textbox', { name: '第 1 组重量' })
  const record = String(Number(await weight.inputValue()) + 5)
  await weight.fill(record)
  await weight.press('Enter')
  for (const n of ['1', '2', '3']) {
    await page
      .getByRole('button', { name: `完成第 ${n} 组`, exact: true })
      .first()
      .click()
    await page.getByRole('dialog').getByRole('button', { name: '开始下一组' }).click()
    await expect(page.getByRole('dialog')).toBeHidden()
  }
  await expect(page.getByRole('button', { name: /^杠铃深蹲.*新纪录/ })).toContainText(
    `${record} kg × 8`,
  )
})

test('a past workout’s sheets keep their content while the next one is read', async ({ page }) => {
  await loadSample(page)
  await page.goto('/workout/history')
  await page.getByRole('button', { name: '补记一次训练' }).click()
  const sheet = page.getByRole('dialog', { name: '补记一次训练' })
  await expect(sheet.getByRole('button', { name: /^记入这/ })).toBeVisible()
  await page.waitForTimeout(SETTLED_MS)
  const day = await eachFrame(page, { selector: 'dialog[open] button', text: '记入这' }, () =>
    sheet.getByRole('button', { name: '前一天' }).click(),
  )
  expect(day.filter((boxes) => boxes.length === 0)).toHaveLength(0)
  await sheet.getByRole('button', { name: '关闭' }).click()

  await page.getByRole('main').getByRole('listitem').getByRole('link').first().click()
  await page
    .getByRole('button', { name: /^加一组：/ })
    .first()
    .click()
  const next = page.getByRole('button', { name: '记入，再加一组' })
  await expect(next).toBeVisible()
  await page.waitForTimeout(SETTLED_MS)
  const sets = await eachFrame(page, { selector: 'dialog[open] button', text: '再加一组' }, () =>
    next.click(),
  )
  expect(places(sets, 'top')).toHaveLength(1)
  expect(sets.filter((boxes) => boxes.length === 0)).toHaveLength(0)
})

test('a tab switch goes from one full screen to the next', async ({ page }) => {
  await loadSample(page)
  // The first visit to each tab, then the way back round, from further down Today.
  for (const name of ['训练', '饮食', '今天', '饮食', '训练', '今天', '训练']) {
    const left = await page.getByRole('heading', { level: 1 }).textContent()
    if (left === '今天')
      await page.evaluate(() => {
        scrollTo(0, 200)
      })
    const frames = await eachFrame(page, { selector: 'main h1, main .bg-surface' }, () =>
      tab(page, name).click(),
    )
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(name)
    expect(await page.evaluate(() => scrollY)).toBe(0)
    const titles = frames.map((boxes) =>
      boxes.filter(({ text }) => ['今天', '训练', '饮食'].includes(text)),
    )
    // One title at a time, each with its cards, and the old one stays where it was.
    expect(
      titles.filter((found) => found.length !== 1),
      name,
    ).toHaveLength(0)
    expect(
      frames.filter((boxes) => boxes.length < 2),
      `blank frames on ${name}`,
    ).toHaveLength(0)
    const old = titles.flat().filter(({ text }) => text === left)
    expect(new Set(old.map(({ bottom }) => Math.round(bottom))).size).toBe(1)
  }
})

// Holds the app's reads back, all or those of one table, until the returned
// function is called. To hold one table, wait for the page's own reads first
// (`dataLoaded`): the one of every table that it starts with would wait too, and
// a write behind that one holds back tables that are not meant to be (L-144).
async function holdReads(page: Page, table?: string): Promise<() => Promise<void>> {
  const held = await page.evaluateHandle(async (only) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('gainframe')
      request.onsuccess = () => {
        resolve(request.result)
      }
      request.onerror = () => {
        reject(new Error('cannot open the database'))
      }
    })
    const tables = only === undefined ? [...db.objectStoreNames] : [only]
    const store = db.transaction(tables, 'readwrite').objectStore(tables[0] ?? '')
    const state = { on: true }
    // A write transaction stays open while it has a request to answer.
    const keepOpen = () => {
      if (state.on) store.count().onsuccess = keepOpen
      else db.close()
    }
    keepOpen()
    return state
  }, table)
  return () =>
    held.evaluate((state) => {
      state.on = false
    })
}

// The day's cards mount once its meals are read: before the tab stops waiting,
// or after. The frequent foods among them never come, so their gate would keep
// them hidden for its own second (L-144).
for (const mealsAfterMs of [300, 1200])
  test(`a tab that stopped waiting hides no cards, meals read after ${String(mealsAfterMs)} ms`, async ({
    page,
  }) => {
    await loadSample(page)
    await trackReads(page)
    // Not from Today, whose own foods Dexie would give again without a read.
    await page.goto('/workout')
    await expect(page.locator('[data-tab-screen]')).toHaveAttribute('data-tab-screen', 'shown')
    await dataLoaded(page)
    const releaseMeals = await holdReads(page, 'meals')
    const releaseFoods = await holdReads(page, 'foods')
    const hidden = '[data-tab-screen="shown"]:has([data-settled="false"]) h1'
    const frames = await eachFrame(page, { selector: hidden }, async () => {
      await tab(page, '饮食').click()
      await page.waitForTimeout(mealsAfterMs)
      await releaseMeals()
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('饮食')
      await expect(page.getByRole('link', { name: '手动添加' })).toBeVisible()
    })
    await releaseFoods()
    expect(frames.flat()).toHaveLength(0)
  })

test('a sheet opens at its full height, so its close button stays under a tap', async ({
  page,
}) => {
  await loadSample(page)
  const close = { selector: 'dialog[open] button[aria-label="关闭"]' }

  await test.step('read by the sheet: the targets', async () => {
    await page.goto('/food#targets', { waitUntil: 'commit' })
    const frames = await eachFrame(page, close, () =>
      expect(page.getByRole('dialog').getByRole('button', { name: '关闭' })).toBeVisible(),
    )
    expect(places(frames, 'top')).toHaveLength(1)
  })

  for (const { from, open } of [
    { from: '/workout/history', open: '补记一次训练' },
    { from: '/workout', open: '练轻一周' },
  ])
    await test.step(`read by its content: ${open}`, async () => {
      await page.goto(from)
      const button = page.getByRole('button', { name: open })
      await expect(button).toBeVisible()
      const release = await holdReads(page)
      const frames = await eachFrame(page, close, async () => {
        await button.click()
        await page.waitForTimeout(200)
        await release()
        await expect(page.getByRole('dialog').getByRole('button', { name: '关闭' })).toBeVisible()
      })
      expect(places(frames, 'top')).toHaveLength(1)
    })
})

test('going back to a tab goes from one full screen to the next', async ({ page }) => {
  await loadSample(page)
  const ways = [
    { from: '/', open: 'a[href="/settings"]', to: '今天' },
    { from: '/', open: 'a[href="/progress"]', to: '今天' },
    { from: '/food', open: 'a[href^="/food/add"]', to: '饮食' },
    { from: '/workout', open: 'a[href="/workout/exercises"]', to: '训练' },
    { from: '/workout', open: 'a[href="/workout/history"]', to: '训练' },
  ]
  for (const { from, open, to } of ways) {
    await page.goto(from)
    await page.locator('main').locator(open).first().click()
    await expect(page.locator('[data-back-link]')).toBeVisible()
    await page.waitForTimeout(SETTLED_MS)
    const left = await page.getByRole('heading', { level: 1 }).textContent()
    const frames = await eachFrame(page, { selector: 'main h1, main .bg-surface' }, () =>
      page.locator('[data-back-link]').click(),
    )
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(to)
    const titles = frames.map((boxes) =>
      boxes.map(({ text }) => text).filter((text) => text === left || text === to),
    )
    expect(new Set(titles.flat()), `${String(left)} to ${to}`).toEqual(new Set([left, to]))
    expect(titles.filter((found) => found.length !== 1)).toHaveLength(0)
    expect(
      frames.filter((boxes) => boxes.length < 2),
      `blank frames from ${String(left)}`,
    ).toHaveLength(0)
    await expect(page.locator('.held-page')).toBeEmpty()
  }
})

// Where each element of the page stands on the screen, with what its fields hold.
const picture = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('main *')]
      .filter((element) => getComputedStyle(element).visibility === 'visible')
      .map((element) => {
        const { x, y, width, height } = element.getBoundingClientRect()
        const value = element instanceof HTMLInputElement ? element.value : ''
        return [element.tagName, ...[x, y, width, height].map(Math.round), value].join(' ')
      }),
  )

test('a page left for a tab stays as it was, takes no tap, and goes', async ({ page }) => {
  await loadSample(page)
  const held = page.locator('.held-page')

  await test.step('scrolled, with typed text and a docked button', async () => {
    await page.goto('/food')
    await page.getByRole('link', { name: '手动添加' }).click()
    await page.getByRole('searchbox').fill('饭')
    await expect(page.getByRole('main').getByRole('listitem').nth(8)).toBeAttached()
    await page.getByRole('searchbox').blur()
    await page.evaluate(() => {
      scrollTo(0, 150)
    })
    await page.waitForTimeout(SETTLED_MS)
    const before = await picture(page)
    const release = await holdReads(page)
    await tab(page, '训练').click()
    await expect(page).toHaveURL(/\/workout\/?$/)
    expect(await picture(page)).toEqual(before)
    const row = await held.locator('li').nth(3).boundingBox()
    if (row === null) throw new Error('no row')
    await page.mouse.click(row.x + row.width / 2, row.y + row.height / 2)
    await release()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('训练')
    await expect(held).toBeEmpty()
    await expect(page).toHaveURL(/\/workout\/?$/)
  })

  await test.step('a conversation that scrolls on its own', async () => {
    await page.goto('/')
    await page.locator('main a[href="/coach"]').click()
    await page.addStyleTag({ content: '.viewport-screen-scroll > * { min-height: 200vh }' })
    const talk = page.locator('.viewport-screen-scroll')
    await page.waitForTimeout(SETTLED_MS)
    const scrolled = await talk.evaluate((element) => {
      element.scrollTop = 60
      return element.scrollTop
    })
    expect(scrolled).toBeGreaterThan(0)
    const before = await picture(page)
    const release = await holdReads(page)
    await page.locator('[data-back-link]').click()
    await expect(page).toHaveURL(/:\d+\/$/)
    expect(await picture(page)).toEqual(before)
    await release()
    await expect(held).toBeEmpty()
  })

  // The iPhone's swipe back has shown the tab by then.
  await test.step('not after a step back by the browser', async () => {
    await page.locator('main a[href="/settings"]').click()
    await expect(page.locator('[data-back-link]')).toBeVisible()
    const release = await holdReads(page)
    await page.goBack()
    await expect(page.locator('[data-tab-screen]')).toHaveAttribute('data-tab-screen', 'shown')
    await expect(held).toBeEmpty()
    await release()
  })

  await test.step('but again for a link tapped after such a step', async () => {
    await page.locator('main a[href="/settings"]').click()
    await page.locator('main a[href^="/settings/data"]').click()
    await expect(page).toHaveURL(/\/settings\/data\/?$/)
    await page.goBack()
    await expect(page).toHaveURL(/\/settings\/?$/)
    await page.waitForTimeout(SETTLED_MS)
    const release = await holdReads(page)
    await tab(page, '饮食').click()
    await expect(page).toHaveURL(/\/food\/?$/)
    await expect(held.locator('h1')).toHaveText('设置')
    await release()
    await expect(held).toBeEmpty()
  })
})

test('a tab left before it was ready does not come back', async ({ page }) => {
  await loadSample(page)
  await page.goto('/food')
  await expect(page.getByRole('heading', { name: '常吃' })).toBeVisible()
  await tab(page, '今天').click()
  await expect(page.locator('[data-tab-screen]')).toHaveAttribute('data-tab-screen', 'shown')
  // Longer than a screen waits for its reads.
  await page.waitForTimeout(1200)

  const release = await holdReads(page)
  await tab(page, '训练').click()
  await expect(page).toHaveURL(/\/workout\/?$/)
  await expect(page.locator('[data-tab-screen="held"]')).toHaveCount(1)
  await tab(page, '今天').click()
  await expect(page).toHaveURL(/:\d+\/$/)
  await release()
  await page.waitForTimeout(SETTLED_MS)

  await expect(page.locator('[data-tab-screen]')).toHaveCount(1)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('今天')
  // It scrolls with the page again.
  await page.evaluate(() => {
    scrollTo(0, 100)
  })
  await expect(page.getByRole('heading', { level: 1 })).not.toBeInViewport()
})

test('the Food tab keeps its day while it is left, and its place while a sheet closes', async ({
  page,
}) => {
  await loadSample(page)
  const yesterday = await page.evaluate(() => {
    const date = new Date()
    date.setDate(date.getDate() - 1)
    const two = (value: number) => String(value).padStart(2, '0')
    return `${String(date.getFullYear())}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
  })
  await page.goto(`/food#${yesterday}`)
  await expect(page.getByRole('listitem').first()).toBeVisible()
  const release = await holdReads(page)
  const line = page.locator('[data-tab-screen="held"] header')
  const day = await page.locator('main header').innerText()
  await tab(page, '训练').click()
  await expect(line).toHaveText(day.replaceAll('\n', ''))
  await release()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('训练')

  // The fragment goes when the sheet closes; the page is longer than the screen.
  await page.goto('/food#targets')
  await page.addStyleTag({ content: 'main { min-height: 300vh }' })
  await page.getByRole('dialog').getByRole('button', { name: '关闭' }).click()
  await expect(page).toHaveURL(/\/food$/)
  await page.waitForTimeout(SETTLED_MS)
  expect(await page.evaluate(() => scrollY)).toBe(0)
})

test('the Food tab changes to another day in one step', async ({ page }) => {
  await loadSample(page)
  await page.goto('/food')
  await expect(page.getByRole('heading', { name: '常吃' })).toBeVisible()
  for (const name of ['前一天', '后一天']) {
    const frames = await eachFrame(page, { selector: 'main a', text: '手动添加' }, () =>
      page.getByRole('button', { name }).click(),
    )
    expect(places(frames, 'top')).toHaveLength(2)
  }
})

test('pages opened by a tap show what they hold in place', async ({ page }) => {
  await startWorkout(page)
  await page.goto('/food')
  await expect(page.getByRole('heading', { name: '常吃' })).toBeVisible()

  const back = await eachFrame(page, { selector: '[data-back-link]' }, () =>
    page.getByRole('link', { name: '手动添加' }).click(),
  )
  expect(new Set(back.flat().map(({ text }) => text))).toEqual(new Set(['返回']))

  const settings = await eachFrame(page, { selector: 'main a[href^="/settings"]' }, () =>
    tab(page, '今天').click(),
  )
  expect(places(settings, 'top')).toHaveLength(1)

  // The workout in progress leads the tab, with the name of its day.
  const plans = await eachFrame(page, { selector: 'main a', text: '训练计划' }, () =>
    tab(page, '训练').click(),
  )
  expect(places(plans, 'top')).toHaveLength(1)

  const chest = await eachFrame(page, { selector: '[role="group"] button', text: '胸' }, () =>
    page.getByRole('link', { name: /^动作库/ }).click(),
  )
  expect(places(chest, 'left')).toHaveLength(1)

  await page.goto('/settings')
  const restore = await eachFrame(page, { selector: 'main button', text: '从文件导入' }, () =>
    page.getByRole('link', { name: /数据和备份/ }).click(),
  )
  expect(places(restore, 'top')).toHaveLength(1)
})

test('the start card stays until the empty workout has opened', async ({ page }) => {
  await loadSample(page)
  await page.goto('/workout')
  const empty = page.getByRole('button', { name: '空白训练' })
  await expect(empty).toBeVisible()
  const frames = await eachFrame(page, { selector: 'main a[href^="/workout/session"]' }, () =>
    empty.click(),
  )
  await expect(page).toHaveURL(/\/workout\/session\/?$/)
  expect(frames.flat()).toHaveLength(0)
})

// The meal is stored before the Food tab opens, and the page's lists read it.
test("saving a first meal does not swap the everyday foods for the user's own", async ({
  page,
}) => {
  await page.goto('/food/add')
  await page
    .getByRole('main')
    .getByRole('button', { name: /^加一份/ })
    .first()
    .click()
  const frames = await eachFrame(page, { selector: 'main h2', text: '常吃' }, () =>
    page.getByRole('button', { name: /^记入.* · 1 项/ }).click(),
  )
  await expect(page).toHaveURL(/\/food\/?$/)
  expect(frames.flat()).toHaveLength(0)
})

test('the page of a past workout never shows another title', async ({ page }) => {
  await loadSample(page)
  await page.goto('/workout/history')
  const row = page.getByRole('main').getByRole('listitem').getByRole('link').first()
  await expect(row).toBeVisible()
  // Only the workout's page leads back to the history.
  const frames = await eachFrame(
    page,
    { selector: 'main:has(a[href^="/workout/history"]) h1' },
    () => row.click(),
  )
  const name = await page.getByRole('heading', { level: 1 }).textContent()
  const titles = new Set(frames.flat().map(({ text }) => text.trim()))
  titles.delete('')
  expect([...titles]).toEqual([name])
})

test('the set panel keeps its height between kg and lb', async ({ page }) => {
  await startWorkout(page)
  const switchUnit = page.getByRole('button', { name: /^这个动作改用/ })
  const heights = new Set<number>()
  // To lb, which adds the weight in kg, and back.
  for (let step = 0; step < 2; step += 1) {
    const label = (await switchUnit.getAttribute('aria-label')) ?? ''
    const frames = await eachFrame(page, { selector: '.set-panel' }, () => switchUnit.click())
    await expect(switchUnit).not.toHaveAttribute('aria-label', label)
    for (const { top, bottom } of frames.flat()) heights.add(Math.round(bottom - top))
  }
  expect(heights.size).toBe(1)
})
