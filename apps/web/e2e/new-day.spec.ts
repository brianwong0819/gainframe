import { expect, type Page, test } from '@playwright/test'

import { put, uuidv7 } from './seed'

// ROADMAP M7-29: an installed app left open overnight is resumed, not loaded
// anew, and shows the new day. Today's page is in `today-done.spec.ts`.
test.use({ locale: 'zh-CN' })

const evening = new Date(2026, 11, 3, 21)
const morning = new Date(evening.getTime() + 11 * 60 * 60 * 1000)

async function logDinner(page: Page) {
  const instant = new Date(evening.getTime() - 60 * 60 * 1000)
  const row = {
    userId: null,
    createdAt: instant.toISOString(),
    updatedAt: instant.toISOString(),
    deletedAt: null,
  }
  const mealId = uuidv7(instant.getTime())
  await put(page, {
    profiles: [
      {
        ...row,
        id: uuidv7(instant.getTime() + 2),
        proteinMode: 'fixed',
        proteinValue: 140,
        kcalTarget: 2800,
        sex: null,
        birthYear: null,
        heightCm: null,
        activityLevel: null,
        phase: 'bulk',
        timeZone: null,
        kcalTargetSetAt: null,
      },
    ],
    meals: [
      {
        ...row,
        id: mealId,
        eatenAt: instant.toISOString(),
        localDate: '2026-12-03',
        mealType: 'dinner',
        name: null,
        photoKey: null,
      },
    ],
    mealItems: [
      {
        ...row,
        id: uuidv7(instant.getTime() + 1),
        mealId,
        position: 0,
        name: '鸡胸饭',
        grams: 300,
        proteinG: 40,
        kcal: 500,
        source: 'manual',
        aiRaw: null,
      },
    ],
  })
}

async function openFoodAtNight(page: Page) {
  await page.clock.setFixedTime(evening)
  await page.goto('/food')
  await expect(page.getByText('今天还没有记录饮食。')).toBeVisible()
  await logDinner(page)
  await page.reload()
  await expect(page.getByText('鸡胸饭').first()).toBeVisible()
}

// The app comes back to the foreground the next morning.
async function resumeNextMorning(page: Page) {
  await page.clock.setFixedTime(morning)
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
}

test('the Food tab left open overnight shows the new day', async ({ page }) => {
  await openFoodAtNight(page)
  const nextDay = page.getByRole('button', { name: '后一天' })
  await expect(nextDay).toBeDisabled()
  await resumeNextMorning(page)
  await expect(page.getByText('今天还没有记录饮食。')).toBeVisible()
  await expect(nextDay).toBeDisabled()
  await page.getByRole('button', { name: '前一天' }).click()
  await expect(page.getByText('鸡胸饭').first()).toBeVisible()
  await nextDay.click()
  await expect(page.getByText('今天还没有记录饮食。')).toBeVisible()
})

test('an earlier day the user chose stays', async ({ page }) => {
  await openFoodAtNight(page)
  await page.getByRole('button', { name: '前一天' }).click()
  await expect(page.getByText('12月2日').first()).toBeVisible()
  await resumeNextMorning(page)
  await expect(page.getByRole('button', { name: '后一天' })).toBeEnabled()
  await expect(page.getByText('12月2日').first()).toBeVisible()
})

test('Progress left open overnight counts the new day', async ({ page }) => {
  await openFoodAtNight(page)
  await page.getByRole('link', { name: '今天', exact: true }).click()
  await page.getByRole('link', { name: /^进度/ }).click()
  // The protein card covers the days before today, so last night's dinner is
  // counted from the morning on.
  const card = page.locator('a[href^="/progress/protein"]')
  // Only Progress says this; Today has a protein heading too (L-128).
  await expect(page.getByText('记了饮食，这里会显示每天蛋白质够不够。')).toBeVisible()
  await expect(card).toHaveCount(0)
  await resumeNextMorning(page)
  await expect(card).toBeVisible()
})
