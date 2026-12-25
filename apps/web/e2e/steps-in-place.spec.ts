import { expect, type Page, test } from '@playwright/test'

// Faults that lasted 50 to 300 ms after a tap, which no picture of a page at
// rest shows: found by filming every flow (ROADMAP M7-35, L-134). Each test
// samples the page in every frame while it takes the step. The tests run in
// Chinese, the language the export renders.
test.use({ locale: 'zh-CN' })

const SETTLED_MS = 700

interface Box {
  text: string
  top: number
  bottom: number
  left: number
}

/**
 * Runs `step` and returns the visible elements that match `selector` and hold
 * `text`, for each frame from before the step until the page has settled.
 */
async function eachFrame(
  page: Page,
  { selector, text = '' }: { selector: string; text?: string },
  step: () => Promise<void>,
): Promise<Box[][]> {
  await page.evaluate(
    (wanted) => {
      const frames: Box[][] = []
      const sampling = { frames, running: true }
      Object.assign(window, { sampling })
      const sample = () => {
        if (!sampling.running) return
        const found = [...document.querySelectorAll(wanted.selector)].filter(
          (element) =>
            element.textContent.includes(wanted.text) &&
            element.getClientRects().length > 0 &&
            getComputedStyle(element).visibility === 'visible',
        )
        frames.push(
          found.map((element) => {
            const { top, bottom, left } = element.getBoundingClientRect()
            return { text: element.textContent, top: top + scrollY, bottom, left }
          }),
        )
        requestAnimationFrame(sample)
      }
      sample()
    },
    { selector, text },
  )
  await step()
  await page.waitForTimeout(SETTLED_MS)
  return page.evaluate(() => {
    const { sampling } = window as unknown as { sampling: { frames: Box[][]; running: boolean } }
    sampling.running = false
    return sampling.frames
  })
}

/** Every place the element had, in order; whole pixels. */
function places(frames: Box[][], edge: 'top' | 'left'): number[] {
  return [...new Set(frames.flatMap((boxes) => boxes.map((box) => Math.round(box[edge]))))]
}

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
