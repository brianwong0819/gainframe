import { expect, type Page, test } from '@playwright/test'

import { put, uuidv7 } from './seed.ts'

// ROADMAP M4-12: yesterday's routine breakfast is offered in one tap, and any
// meal can be logged again today from its sheet; both can be undone. M9-04:
// the usual breakfast takes that place once the app knows it.
test.use({ locale: 'zh-CN', timezoneId: 'Asia/Kuala_Lumpur' })

// 08:30 in Kuala Lumpur: breakfast time on 2026-12-02.
const NOW = new Date('2026-12-02T08:30:00+08:00')

// A meal of `localDate` at `time` (Kuala Lumpur) with one 1-portion item per name.
function meal(localDate: string, time: string, mealType: string, names: string[]) {
  const at = new Date(`${localDate}T${time}:00+08:00`)
  const instant = at.toISOString()
  const base = { userId: null, createdAt: instant, updatedAt: instant, deletedAt: null }
  const id = uuidv7(at.getTime())
  return {
    meal: { ...base, id, eatenAt: instant, localDate, mealType, name: null, photoKey: null },
    items: names.map((name, position) => ({
      ...base,
      id: uuidv7(at.getTime() + position + 1),
      mealId: id,
      position,
      name,
      grams: 100,
      proteinG: 12,
      kcal: 150,
      source: 'manual',
      aiRaw: null,
    })),
  }
}

// Eggs and milk at breakfast on the three days before today make both habit
// foods; yesterday's lunch was nasi lemak, eaten only once.
async function seed(page: Page) {
  const meals = [
    meal('2026-11-29', '08:00', 'breakfast', ['鸡蛋', '牛奶']),
    meal('2026-11-30', '08:00', 'breakfast', ['鸡蛋', '牛奶']),
    meal('2026-12-01', '08:00', 'breakfast', ['鸡蛋', '牛奶']),
    meal('2026-12-01', '13:00', 'lunch', ['椰浆饭']),
  ]
  await put(page, {
    meals: meals.map((entry) => entry.meal),
    mealItems: meals.flatMap((entry) => entry.items),
  })
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW)
  await page.goto('/food')
  await expect(page.getByText('今天还没有记录饮食。')).toBeVisible()
  await seed(page)
  await page.reload()
})

test("yesterday's routine breakfast is logged in one tap and undone", async ({ page }) => {
  const meals = page.getByRole('list').filter({ hasText: '鸡蛋 · 牛奶' })
  await expect(page.getByText('跟昨天早餐一样？')).toBeVisible()
  await expect(page.getByText('蛋白质 24 g')).toBeVisible()

  await page.getByRole('button', { name: '按昨天的早餐记一份：鸡蛋 · 牛奶' }).click()
  await expect(page.getByText('已记到今天：鸡蛋')).toBeVisible()
  await expect(meals.getByRole('listitem')).toHaveCount(1)
  await expect(meals).toContainText('早餐')
  // A breakfast is logged today, so the offer leaves.
  await expect(page.getByText('跟昨天早餐一样？')).toBeHidden()

  // The page is shorter than the screen, and the toast still stands just above
  // the tab bar (M7-84).
  const undo = page.getByRole('button', { name: '撤销' })
  const tabBar = page.getByRole('navigation', { name: '主导航' })
  await expect
    .poll(async () => {
      const toast = await undo.locator('..').boundingBox()
      const bar = await tabBar.boundingBox()
      return toast === null || bar === null ? null : Math.round(bar.y - toast.y - toast.height)
    })
    .toBe(8)

  await undo.click()
  await expect(page.getByText('今天还没有记录饮食。')).toBeVisible()
  await expect(page.getByText('跟昨天早餐一样？')).toBeVisible()
})

test('a meal of an earlier day is logged again today from its sheet', async ({ page }) => {
  await page.getByRole('button', { name: '前一天' }).click()
  await page.getByRole('listitem').filter({ hasText: '椰浆饭' }).getByRole('button').click()
  const sheet = page.getByRole('dialog', { name: '椰浆饭' })
  await sheet.getByRole('button', { name: '今天再记一次' }).click()
  await expect(sheet).toBeHidden()
  await expect(page.getByText('已记到今天：椰浆饭')).toBeVisible()

  // The copy counts for today, as lunch with the same grams and figures.
  await page.getByRole('button', { name: '后一天' }).click()
  const logged = page.getByRole('listitem').filter({ hasText: '椰浆饭' })
  await expect(logged).toContainText('08:30 · 午餐')
  await expect(logged).toContainText('蛋白质 12 g')
  await expect(logged).toContainText('150 kcal')
})

test('the usual breakfast is offered first, even when yesterday had none', async ({ page }) => {
  // Five more breakfasts make eight; oats are in three of them, so not usual.
  const earlier = ['20', '21', '22', '23', '24'].map((date, index) =>
    meal(
      `2026-11-${date}`,
      '08:00',
      'breakfast',
      index < 3 ? ['鸡蛋', '牛奶', '燕麦'] : ['鸡蛋', '牛奶'],
    ),
  )
  await put(page, {
    meals: earlier.map((entry) => entry.meal),
    mealItems: earlier.flatMap((entry) => entry.items),
  })
  await page.clock.setFixedTime(new Date('2026-12-03T08:30:00+08:00'))
  await page.reload()

  await expect(page.getByText('还是常吃的早餐？')).toBeVisible()
  await expect(page.getByText('跟昨天早餐一样？')).toBeHidden()
  await page.getByRole('button', { name: '按常吃的早餐记一份：鸡蛋 · 牛奶' }).click()
  await expect(page.getByText('已记到今天：鸡蛋')).toBeVisible()
  await expect(page.getByText('还是常吃的早餐？')).toBeHidden()
  const logged = page.getByRole('listitem').filter({ hasText: '鸡蛋 · 牛奶' })
  await expect(logged).toContainText('08:30 · 早餐')

  await page.getByRole('button', { name: '撤销' }).click()
  await expect(page.getByText('还是常吃的早餐？')).toBeVisible()
})
