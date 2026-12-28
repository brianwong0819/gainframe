import { expect, type Page, test } from '@playwright/test'

import { putPlan } from './seed'
import { repeatSample } from './two-years'

// M1-32, L-127: every tap on a set read the whole history of the workout's
// exercises again, so the figure followed later with each workout logged. The
// test counts the rows a tap reads, which does not depend on the machine: as many
// with two years of log as with eight weeks.
test.use({ locale: 'zh-CN' })

// The bench press, squat and row, all in the sample.
const DAY = ['01', '33', '17'].map((end) => `00000000-0000-7000-8000-0000000000${end}`)
const QUIET_MS = 500

// Counts the rows the page reads from IndexedDB, by any of its read methods.
async function countRows(page: Page) {
  await page.addInitScript(() => {
    const read = { rows: 0, at: 0 }
    Object.assign(window, { read })
    const methods = ['get', 'getAll', 'getAllKeys', 'getAllRecords', 'openCursor', 'openKeyCursor']
    for (const prototype of [IDBObjectStore.prototype, IDBIndex.prototype]) {
      for (const method of methods) {
        const original: unknown = Reflect.get(prototype, method)
        if (typeof original !== 'function') continue
        Reflect.set(prototype, method, function (this: unknown, ...args: unknown[]) {
          const request = Reflect.apply(original, this, args) as IDBRequest<unknown>
          request.addEventListener('success', () => {
            const { result } = request
            read.rows += Array.isArray(result) ? result.length : result == null ? 0 : 1
            read.at = performance.now()
          })
          return request
        })
      }
    }
  })
}

const rowsRead = (page: Page) =>
  page.evaluate(() => (Reflect.get(window, 'read') as { rows: number }).rows)

// Waits until the page has read nothing for a moment.
async function quiet(page: Page) {
  await page.waitForFunction(
    (ms) => performance.now() - (Reflect.get(window, 'read') as { at: number }).at > ms,
    QUIET_MS,
  )
}

// The rows read by a tap on "加重量", then by completing the set.
async function tapReads(page: Page, set: number) {
  const panel = page.locator('.set-panel')
  await expect(panel).toContainText(`组 ${String(set)}/3`)
  await quiet(page)
  const before = await rowsRead(page)
  const weight = panel.getByRole('textbox').first()
  const shown = await weight.inputValue()
  await panel.getByRole('button', { name: /加重量$/ }).click()
  await expect(weight).not.toHaveValue(shown)
  await quiet(page)
  const stepped = await rowsRead(page)
  await panel.getByRole('button', { name: /^完成第/ }).click()
  const rest = page.getByRole('dialog', { name: '组间休息' })
  await expect(rest).toBeVisible()
  await quiet(page)
  const completed = await rowsRead(page)
  await rest.getByRole('button', { name: '开始下一组' }).click()
  await expect(rest).toBeHidden()
  return { step: stepped - before, complete: completed - stepped }
}

test('a tap on a set reads no more with two years of log than with eight weeks', async ({
  page,
}) => {
  await countRows(page)
  await page.goto('/')
  await page.getByRole('button', { name: '看示例数据' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
  // Now, so that it is the current plan and not the sample's, which began eight weeks ago.
  await putPlan(page, '推', DAY, 3, Date.now())
  await page.goto('/workout')
  await page.getByRole('button', { name: '开始「推」' }).click()
  const short = await tapReads(page, 1)

  await repeatSample(page)
  await page.reload()
  const long = await tapReads(page, 2)

  expect(short.step).toBeGreaterThan(0)
  expect(long.step).toBeLessThanOrEqual(short.step)
  // The outbox and the rest add a row or two, not a history.
  expect(long.complete).toBeLessThanOrEqual(short.complete + 5)
})
