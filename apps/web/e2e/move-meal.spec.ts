import { expect, type Page, test } from '@playwright/test'

import { put, uuidv7 } from './seed.ts'

// ROADMAP M3-19: a meal's sheet moves it to another day.
test.use({ locale: 'zh-CN', timezoneId: 'Asia/Kuala_Lumpur' })

// A meal eaten in the small hours keeps its time when it moves to the day
// before, so both the meal and the clock are fixed (L-138).
const EATEN = new Date('2026-12-03T12:00:00+08:00')
const NOW = new Date('2026-12-03T15:00:00+08:00')

// An estimated meal of today, as the photo flow stores it.
async function seedMeal(page: Page) {
  await page.clock.setFixedTime(NOW)
  await page.goto('/food')
  await expect(page.getByText('今天还没有记录饮食。')).toBeVisible()
  const at = EATEN.getTime()
  const instant = EATEN.toISOString()
  const row = { userId: null, deletedAt: null, createdAt: instant, updatedAt: instant }
  const mealId = uuidv7(at)
  await put(page, {
    meals: [
      {
        ...row,
        id: mealId,
        eatenAt: instant,
        localDate: '2026-12-03',
        mealType: 'lunch',
        name: null,
        photoKey: null,
      },
    ],
    mealItems: [
      {
        ...row,
        id: uuidv7(at + 1),
        mealId,
        position: 0,
        name: '鸡饭',
        grams: 350,
        proteinG: 32,
        kcal: 610,
        source: 'ai',
        aiRaw: {
          seen: '一盘鸡肉饭',
          entryId: null,
          grams: 300,
          confidence: 'medium',
          alternativeIds: [],
          proteinPer100G: 9,
          kcalPer100G: 174,
          remember: true,
          oilSauce: 'usual',
        },
      },
    ],
  })
  await page.reload()
}

const meal = (page: Page) => page.getByRole('listitem').filter({ hasText: '鸡饭' })

test('a meal is moved to yesterday and back, and both days follow', async ({ page }) => {
  await seedMeal(page)
  await expect(page.getByText('热量 610')).toBeVisible()
  await meal(page).getByRole('button').first().click()

  const sheet = page.getByRole('dialog', { name: '鸡饭' })
  await expect(sheet.getByRole('button', { name: '后一天' })).toBeDisabled()
  await expect(sheet.getByRole('button', { name: /^移到 / })).toBeHidden()
  await sheet.getByRole('button', { name: '前一天' }).click()
  await sheet.getByRole('button', { name: /^移到 / }).click()

  // It left today, and the line says where to.
  await expect(sheet).toBeHidden()
  await expect(page.getByText(/^已移到 /)).toBeVisible()
  await expect(page.getByText('今天还没有记录饮食。')).toBeVisible()

  await page.getByRole('button', { name: '前一天' }).click()
  await expect(meal(page)).toContainText('13:00')
  await expect(page.getByText('热量 610')).toBeVisible()

  // Back to today, with its estimate as it was.
  await meal(page).getByRole('button').first().click()
  await expect(sheet.getByText(/一盘鸡肉饭/)).toBeVisible()
  await expect(sheet.getByRole('textbox', { name: '鸡饭的克数' })).toHaveValue('350')
  await sheet.getByRole('button', { name: '后一天' }).click()
  await sheet.getByRole('button', { name: /^移到 / }).click()
  await expect(sheet).toBeHidden()
  await expect(page.getByText('这一天没有记录饮食。')).toBeVisible()
  await page.getByRole('button', { name: '后一天' }).click()
  await expect(meal(page)).toContainText('AI')
  await expect(page.getByText('热量 610')).toBeVisible()
})

test('undo puts a moved meal back where it was', async ({ page }) => {
  await seedMeal(page)
  const line = await meal(page).locator('.num').first().innerText()
  await meal(page).getByRole('button').first().click()
  const sheet = page.getByRole('dialog', { name: '鸡饭' })
  await sheet.getByRole('button', { name: '前一天' }).click()
  await sheet.getByRole('button', { name: /^移到 / }).click()
  await page.getByRole('button', { name: '撤销' }).click()

  await expect(meal(page).locator('.num').first()).toHaveText(line)
})
