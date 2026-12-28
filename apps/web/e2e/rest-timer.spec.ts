import { expect, test } from '@playwright/test'

import { completePanelSet, keepSets } from './complete-set'
import { putPlan } from './seed'

// The rest after a set counts down from its stored end, so it survives a
// reload, and once over it shows how long ago it ended (ROADMAP M1-06, ADR-0005).
// The test runs in Chinese, the language the static export renders.
test.use({ locale: 'zh-CN' })

test('completing a set starts its rest, which survives a reload and ends on a tap', async ({
  page,
}) => {
  await page.clock.install()
  await page.goto('/workout')
  await page.getByRole('button', { name: '开始训练' }).click()
  await page.getByRole('button', { name: '添加动作' }).click()
  await page.getByRole('searchbox').fill('杠铃卧推')
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^杠铃卧推/ })
    .click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await keepSets(page, 2)
  await expect(page.getByRole('button', { name: '完成第 2 组' }).first()).toBeVisible()

  // The bench press rests 180 s by default; +15 s takes it above 3:00. Real
  // time keeps running (slowly in WebKit), so the times are checked as ranges.
  await page.getByRole('main').getByRole('button', { name: '完成第 1 组' }).last().click()
  const sheet = page.getByRole('dialog', { name: '组间休息' })
  await expect(sheet.getByRole('timer')).toHaveText(/^(3:00|2:5\d)$/)
  // The sheet names the set that follows the rest.
  await expect(sheet).toContainText('下一组杠铃卧推 · 组 2/2')
  await sheet.getByRole('button', { name: '多休息 15 秒' }).click()
  await expect(sheet.getByRole('timer')).toHaveText(/^3:(0[1-9]|1[0-5])$/)

  // Closing the sheet leaves the rest running in the set panel.
  await sheet.getByRole('button', { name: '关闭' }).click()
  await expect(sheet).toBeHidden()
  const countdown = page.getByRole('button', { name: '展开休息计时' })
  await expect(countdown).toContainText(/3:(0\d|1[0-5])/)

  // Only the date jumps, as when iOS freezes the app; the clock also keeps
  // running in real time, so allow for the reload itself.
  await page.clock.setSystemTime(Date.now() + 60_000)
  await page.reload()
  await expect(countdown).toContainText(/(1:[3-5]\d|2:[01]\d)/)

  // Past its end the countdown shows the overdue time; a tap ends the rest.
  await page.clock.setSystemTime(Date.now() + 240_000)
  const over = page.getByRole('button', { name: '停止提示音，结束休息' })
  await expect(over).toContainText(/\+(0:[3-5]\d|1:[01]\d)/)
  await over.click()
  await expect(over).toBeHidden()
  await expect(countdown).toBeHidden()
})

// ROADMAP M7-91: an added exercise came with one set, so nothing followed the
// first and no rest started.
test('an exercise added to a blank workout brings its sets, and rests after the first', async ({
  page,
}) => {
  await page.goto('/workout')
  await page.getByRole('button', { name: '开始训练' }).click()
  await page.getByRole('button', { name: '添加动作' }).click()
  await page.getByRole('searchbox').fill('杠铃卧推')
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^杠铃卧推/ })
    .click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.locator('.set-panel')).toContainText('杠铃卧推 · 组 1/3')
  await completePanelSet(page)
  await expect(page.getByRole('dialog', { name: '组间休息' })).toContainText('杠铃卧推 · 组 2/3')
})

// ROADMAP M1-30: the countdown floated over the figures of the sets below, and
// a slice of the row behind showed between the panel and the tab bar.
test('a rest covers no set, and no row shows between the panel and the tab bar', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
  // Three exercises, twice, so the page scrolls.
  const day = ['33', '01', '17'].map((end) => `00000000-0000-7000-8000-0000000000${end}`)
  await putPlan(page, '推', [...day, ...day], 3)
  await page.goto('/workout')
  await page.getByRole('button', { name: '开始「推」' }).click()
  const panel = page.locator('.set-panel')
  await completePanelSet(page)
  await page.getByRole('dialog', { name: '组间休息' }).getByRole('button', { name: '关闭' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(panel.getByRole('button', { name: '展开休息计时' })).toBeVisible()

  for (const share of [0, 0.5, 1]) {
    const faults = await page.evaluate((share) => {
      const { scrollHeight, clientWidth } = document.documentElement
      window.scrollTo({ top: share * (scrollHeight - innerHeight), behavior: 'instant' })
      const box = (selector: string) => {
        const element = document.querySelector(selector)
        if (element === null) throw new Error(`${selector} is not shown`)
        return element.getBoundingClientRect()
      }
      const panel = box('.set-panel')
      const dockTop = box('.screen-dock-band').top
      const statusBar = box('.status-bar-fill').bottom
      const found: string[] = []
      // Above the dock, every point of a card shows that card.
      for (const card of document.querySelectorAll('[data-block]')) {
        const { left, right, top, bottom } = card.getBoundingClientRect()
        for (let y = Math.max(top, statusBar) + 4; y < Math.min(bottom, dockTop) - 4; y += 8) {
          for (let x = left + 4; x < right; x += 16) {
            const hit = document.elementFromPoint(x, y)
            if (!card.contains(hit)) found.push(`card covered at ${String(x)}, ${String(y)}`)
          }
        }
      }
      // Beside the panel and down to the tab bar (hit tests round to a pixel), only the dock's ground shows.
      for (let y = panel.top; y < box('.tab-bar').top - 1; y += 2) {
        for (const x of [2, ...(y > panel.bottom ? [clientWidth / 2] : []), clientWidth - 2]) {
          const hit = document.elementFromPoint(x, y)
          if (hit?.closest('.screen-dock-band') == null)
            found.push(`${hit?.className ?? 'nothing'} shows at ${String(x)}, ${String(y)}`)
        }
      }
      return found
    }, share)
    expect(faults, `scrolled to ${String(share)}`).toEqual([])
  }
})

// M7-30: held sideways, the ring took the full width of the sheet, which put
// half the time left and all three buttons off the screen.
test('the rest sheet fits a phone held sideways', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
  await putPlan(page, '推', ['00000000-0000-7000-8000-000000000001'], 3)
  await page.goto('/workout')
  await page.getByRole('button', { name: '开始「推」' }).click()
  await page.locator('.set-panel').getByRole('button', { name: '完成第 1 组' }).click()
  const sheet = page.getByRole('dialog', { name: '组间休息' })
  await expect(sheet.getByRole('timer')).toBeInViewport({ ratio: 1 })
  await expect(sheet.getByRole('button', { name: '开始下一组' })).toBeInViewport({ ratio: 1 })
})
