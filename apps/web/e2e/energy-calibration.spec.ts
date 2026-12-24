import { expect, type Page, test } from '@playwright/test'

import { putFlatBulk } from './seed'

// ROADMAP M4-11: a bulk whose weight stayed flat for three weeks while the
// food log matched the energy target gets a suggested target one step higher,
// applied in one tap. Every fourth day holds only a lunch, which must not
// pull the average down (M9-05).
test.use({ locale: 'zh-CN' })

async function seed(page: Page) {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
  await putFlatBulk(page, Date.now())
}

// The stored profiles, read straight from IndexedDB.
async function storedProfiles(page: Page): Promise<unknown> {
  return page.evaluate(
    () =>
      new Promise<unknown>((resolve, reject) => {
        const open = indexedDB.open('gainframe')
        open.onerror = () => {
          reject(new Error('IndexedDB did not open'))
        }
        open.onsuccess = () => {
          const read = open.result.transaction('profiles').objectStore('profiles').getAll()
          read.onsuccess = () => {
            open.result.close()
            resolve(read.result)
          }
        }
      }),
  )
}

test('a flat weight on target intake suggests a higher target, applied in one tap', async ({
  page,
}) => {
  await seed(page)
  await page.reload()
  const card = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: '热量目标 · 近 3 周' }) })
  await expect(card).toContainText('偏慢')
  await expect(card).toContainText('近 3 周有 15 天记得完整，平均每天 2,800 kcal')
  await card.getByRole('button', { name: '改成 2,950 kcal' }).click()
  await expect(card).toContainText('每日热量目标已改成 2,950 kcal')
  await expect.poll(() => storedProfiles(page)).toMatchObject([{ kcalTarget: 2950 }])

  // The new target settles for three weeks, so the card leaves.
  await page.reload()
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '热量目标 · 近 3 周' })).toHaveCount(0)
})

test('undo puts the previous target back', async ({ page }) => {
  await seed(page)
  await page.goto('/progress/weight')
  const card = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: '热量目标 · 近 3 周' }) })
  await card.getByRole('button', { name: '改成 2,950 kcal' }).click()
  await card.getByRole('button', { name: '撤销' }).click()
  await expect.poll(() => storedProfiles(page)).toMatchObject([{ kcalTarget: 2800 }])
})
