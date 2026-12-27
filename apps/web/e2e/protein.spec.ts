import { expect, type Page, test } from '@playwright/test'

import { DAY_MS, put, uuidv7 } from './seed'

// ROADMAP M4-07: the protein card of the Progress page and the protein page.
// Fourteen past days are seeded straight into IndexedDB: protein alternates
// between 150 g and 100 g against a 140 g target, one day is 5 g short of it
// (M4-21), one has no meal and one only its lunch (M9-13).
test.use({ locale: 'zh-CN' })

// 150 g on even days ago, but 135 g four days ago; 100 g on odd ones.
const dinnerG = (ago: number) => (ago === 4 ? 75 : ago % 2 === 0 ? 90 : 40)

async function seed(page: Page, withTargets: boolean) {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
  const now = Date.now()
  const base = { userId: null, deletedAt: null }
  const meals = []
  const items = []
  // Days 1 to 14 before today; day 3 has no meal, day 5 only its lunch.
  for (let ago = 1; ago <= 14; ago += 1) {
    if (ago === 3) continue
    const at = new Date(now - ago * DAY_MS)
    const instant = at.toISOString()
    const lunch = { mealType: 'lunch', proteinG: 40, kcal: 800 }
    const eaten =
      ago === 5
        ? [lunch]
        : [
            { mealType: 'breakfast', proteinG: 20, kcal: 600 },
            lunch,
            { mealType: 'dinner', proteinG: dinnerG(ago), kcal: 1200 },
          ]
    for (const [index, { mealType, proteinG, kcal }] of eaten.entries()) {
      const mealId = uuidv7(at.getTime() + index * 2)
      meals.push({
        ...base,
        id: mealId,
        createdAt: instant,
        updatedAt: instant,
        eatenAt: instant,
        localDate: at.toLocaleDateString('en-CA'),
        mealType,
        name: null,
        photoKey: null,
      })
      items.push({
        ...base,
        id: uuidv7(at.getTime() + index * 2 + 1),
        createdAt: instant,
        updatedAt: instant,
        mealId,
        position: 0,
        name: 'Chicken rice',
        grams: 500,
        proteinG,
        kcal,
        source: 'manual',
        aiRaw: null,
      })
    }
  }
  const instant = new Date(now - 20 * DAY_MS).toISOString()
  const profiles = withTargets
    ? [
        {
          ...base,
          id: uuidv7(now - 20 * DAY_MS),
          createdAt: instant,
          updatedAt: instant,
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
      ]
    : []
  await put(page, { meals, mealItems: items, profiles })
}

test('the protein card counts the days on target and opens the protein page', async ({ page }) => {
  await seed(page, true)
  await page.goto('/progress')
  const card = page.getByRole('link', { name: /蛋白质和热量 · 近 14 天/ })
  // Even days ago (2, 4, … 14) met the target, the one with 135 g of 140 g
  // among them: seven of twelve full days. The
  // day with only its lunch counts in neither figure.
  await expect(card).toContainText('7/ 12 天达标')
  await expect(card).toContainText('每天差 12 g · 平均 128 g · 目标 140 g')
  await expect(card).toContainText('另有 1 天只记了一部分，没有算进去')
  await card.click()
  await expect(page).toHaveURL(/\/progress\/protein$/)

  const protein = page
    .locator('section')
    .filter({ has: page.getByRole('img', { name: /每天的蛋白质/ }) })
  await expect(protein).toContainText('每天差 12 g · 平均 128 g · 目标 140 g')
  await expect(page.getByRole('listitem').filter({ hasText: '没记全' })).toHaveCount(1)
  const bars = protein.getByRole('button', { name: /，/ })
  await expect(bars).toHaveCount(14)
  // The last column is yesterday: 100 g, short of the target.
  await bars.last().click()
  await expect(protein.locator('.num.text-title')).toHaveText('100')
  await expect(protein).toContainText('差 40 g')
  const energy = page
    .locator('section')
    .filter({ has: page.getByRole('img', { name: '每天的热量和目标线' }) })
  await expect(energy.locator('.num.text-title')).toHaveText('2,600')
  await bars.last().click()
  await expect(protein.locator('.num.text-title')).toHaveText('7')
  // Four days ago: 135 g is within 95% of the target.
  await bars.nth(10).click()
  await expect(protein.locator('.num.text-title')).toHaveText('135')
  await expect(protein).toContainText('达标 · 目标 140 g')

  await page.getByRole('button', { name: '4 周' }).click()
  await expect(protein.getByRole('button', { name: /，/ })).toHaveCount(28)
  await expect(page.getByText('没记').first()).toBeVisible()
})

test('a past day close to the target is met on the Food tab', async ({ page }) => {
  await seed(page, true)
  const day = new Date(Date.now() - 4 * DAY_MS).toLocaleDateString('en-CA')
  await page.goto(`/food#${day}`)
  const card = page.locator('section').filter({ hasText: '135 / 140 g' })
  await expect(card).toContainText('达标')
  await expect(card).not.toContainText('还差 5 g')
  await expect(card).not.toContainText('没达标')
})

test('the protein card asks for targets first', async ({ page }) => {
  await seed(page, false)
  await page.goto('/progress')
  await expect(page.getByText('设好每日蛋白质和热量目标，这里就能看每天够不够。')).toBeVisible()
  await page.getByRole('link', { name: '去设目标' }).click()
  const targets = page.getByRole('dialog')
  await expect(targets).toBeVisible()
  await targets.getByRole('button', { name: '关闭' }).click()
  await expect(targets).toBeHidden()
  // Coming back to the Food tab does not open the sheet again.
  await expect(page).toHaveURL(/\/food\/?$/)
  await page.getByRole('link', { name: '手动添加' }).click()
  await expect(page).toHaveURL(/\/food\/add\/?$/)
  await page.goBack()
  await expect(page.getByRole('link', { name: '手动添加' })).toBeVisible()
  await expect(targets).toBeHidden()
})
