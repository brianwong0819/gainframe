import { expect, type Page, test } from '@playwright/test'

// ROADMAP M4-27: a weight that fell by 0.27 kg a week while gaining was called
// "slow", and the muscle card said that too little had been gained.
const OLD_WORDS = /偏慢|涨得还少|没涨多少/

const todayCard = (page: Page) =>
  page.locator('section').filter({ has: page.getByRole('button', { name: /^(记体重|修改)$/ }) })

// The sample with its weights mirrored, so the gain is a loss, and its phase.
async function mirroredSample(page: Page, phase: 'bulk' | 'cut', mirror = true) {
  await page.goto('/')
  await page.getByRole('button', { name: '看示例数据' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
  await page.evaluate(
    (to) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('gainframe')
        open.onerror = () => {
          reject(new Error('IndexedDB did not open'))
        }
        open.onsuccess = () => {
          const transaction = open.result.transaction(['bodyMetrics', 'profiles'], 'readwrite')
          const change = (store: string, edit: (row: Record<string, unknown>) => object) => {
            const request = transaction.objectStore(store).openCursor()
            request.onsuccess = () => {
              const cursor = request.result
              if (cursor === null) return
              cursor.update(edit(cursor.value as Record<string, unknown>))
              cursor.continue()
            }
          }
          if (to.mirror) {
            change('bodyMetrics', (row) => ({ ...row, weightKg: 126 - Number(row.weightKg) }))
          }
          change('profiles', (row) => ({ ...row, phase: to.phase }))
          transaction.oncomplete = () => {
            open.result.close()
            resolve()
          }
        }
      }),
    { phase, mirror },
  )
}

test.describe('in Chinese', () => {
  test.use({ locale: 'zh-CN' })

  test('a falling weight is named on every page while gaining', async ({ page }) => {
    await mirroredSample(page, 'bulk')
    const main = page.getByRole('main')

    await page.goto('/')
    await expect(todayCard(page)).toContainText('在往下掉')
    await expect(main).not.toContainText(OLD_WORDS)

    await page.goto('/progress')
    await expect(page.locator('a[href^="/progress/weight"]').first()).toContainText('在往下掉')
    await expect(main).toContainText('体重掉了')
    await expect(main).not.toContainText(OLD_WORDS)

    await page.goto('/progress/weight')
    await expect(main).toContainText('在往下掉 · 每周 -')
    await expect(main).toContainText(/体重在往下掉，很可能是没吃够|吃够了体重还在往下掉/)
    await expect(page.getByRole('heading', { name: '体重和围度的变化' })).toBeVisible()
    await expect(main).toContainText('这段时间体重是往下掉的')
    await expect(main).not.toContainText(OLD_WORDS)

    await page.goto('/progress/known')
    await expect(main).toContainText('体重是往下掉的')
    await expect(main).not.toContainText(OLD_WORDS)
  })

  test('a rising weight is named while cutting', async ({ page }) => {
    await mirroredSample(page, 'cut', false)
    await page.goto('/')
    await expect(todayCard(page)).toContainText('在往上涨')
    await page.goto('/progress/weight')
    await expect(page.getByRole('main')).toContainText('在往上涨 · 每周 +')
    await expect(page.getByRole('main')).not.toContainText('偏慢')
  })
})
