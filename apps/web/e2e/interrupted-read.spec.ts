import { expect, type Page, test } from '@playwright/test'

// ROADMAP M7-98: iOS aborts the open IndexedDB transaction when it suspends the
// app, and the read then fails with the error thrown here.
test.use({ locale: 'zh-CN' })

// The next `times` reads of a day's meals fail. Called on an open page: the read
// that opens the database runs again by itself, which would hide the failure.
async function interruptReads(page: Page, times: number) {
  await page.evaluate((failures) => {
    const openCursor: unknown = Reflect.get(IDBIndex.prototype, 'openCursor')
    if (typeof openCursor !== 'function') throw new Error('No openCursor')
    let left = failures
    Reflect.set(IDBIndex.prototype, 'openCursor', function (this: IDBIndex, ...args: unknown[]) {
      if (left > 0 && this.objectStore.name === 'meals' && this.name === 'localDate') {
        left -= 1
        throw new DOMException(
          'Attempt to open a cursor in database without an in-progress transaction',
          'UnknownError',
        )
      }
      const request: unknown = Reflect.apply(openCursor, this, args)
      return request
    })
  }, times)
}

test('a day of the Food tab opens although its first read was interrupted', async ({ page }) => {
  await page.goto('/food')
  await expect(page.getByText('今天还没有记录饮食。')).toBeVisible()
  await interruptReads(page, 1)
  await page.getByRole('button', { name: '前一天' }).click()
  await expect(page.getByText('这一天没有记录饮食。')).toBeVisible()
  await page.goto('/settings/diagnostics')
  await expect(page.getByText('没有错误记录。')).toBeVisible()
})

test('a second interruption in a row shows the error screen and is recorded', async ({ page }) => {
  await page.goto('/food')
  await expect(page.getByText('今天还没有记录饮食。')).toBeVisible()
  await interruptReads(page, 2)
  await page.getByRole('button', { name: '前一天' }).click()
  await expect(page.getByRole('button', { name: '重试' })).toBeVisible()
  await page.goto('/settings/diagnostics')
  await expect(page.getByText(/without an in-progress transaction/)).toBeVisible()
})
