import { expect, type Locator, type Page, test } from '@playwright/test'

import { dataLoaded, delayScripts, trackReads } from './loaded.ts'
import { DAY_MS, keepEstimatedPhoto, mealPhoto, put, signInAs, uuidv7 } from './seed.ts'

// ROADMAP M3-02: the daily targets are set on the Food tab, from the day card.
test.use({ locale: 'zh-CN' })

test('setting the daily targets turns the day card into protein to go', async ({ page }) => {
  await page.goto('/food')
  await expect(page.getByText('今天还没有记录饮食。')).toBeVisible()
  await page.getByRole('button', { name: '设定每日目标' }).click()

  const sheet = page.getByRole('dialog', { name: '每日目标' })
  await sheet.getByRole('button', { name: '提高蛋白质目标' }).click()
  await expect(sheet.getByRole('textbox', { name: '蛋白质目标（克）' })).toHaveValue('145')
  // The button stays after a change, so the steppers keep their place (M7-92).
  await expect(sheet.getByRole('button', { name: '用这个目标' })).toBeVisible()
  await sheet.getByRole('button', { name: '关闭' }).click()
  await expect(sheet).toBeHidden()

  await expect(page.getByText('还差', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: '修改每日目标' })).toContainText('0 / 145 g')
  await expect(page.getByText('热量 0 / 2,800 kcal')).toBeVisible()
  await expect(page.getByText('还差 2,800 kcal')).toBeVisible()

  // The target is stored: it survives a reload.
  await page.reload()
  await expect(page.getByRole('button', { name: '修改每日目标' })).toContainText('0 / 145 g')
})

// ROADMAP M7-93: the button for a new food was elsewhere and its form empty.
test('a search that finds nothing starts a new food of that name', async ({ page }) => {
  await page.goto('/food/add')
  await page.getByRole('searchbox', { name: '搜索食物' }).fill('妈妈的卤肉')
  await page.getByRole('button', { name: '新建“妈妈的卤肉”' }).click()
  const sheet = page.getByRole('dialog', { name: '新建食物' })
  await expect(sheet.getByLabel('名称')).toHaveValue('妈妈的卤肉')
  await sheet.getByLabel('每份克数').fill('100')
  await sheet.getByLabel('蛋白质 g').fill('20')
  await sheet.getByLabel('热量 kcal').fill('250')
  await sheet.getByRole('button', { name: '加入这餐' }).click()
  await expect(sheet).toBeHidden()
  await expect(page.getByRole('button', { name: '减一份妈妈的卤肉' })).toBeVisible()
  await page.getByRole('button', { name: '新建食物' }).click()
  await expect(sheet.getByLabel('名称')).toHaveValue('')
})

test('a meal typed from a label is logged, and its food is then one tap away', async ({ page }) => {
  await page.goto('/food')
  await page.getByRole('link', { name: '手动添加' }).click()
  await expect(page).toHaveURL(/\/food\/add\/?$/)
  await expect(page.getByRole('button', { name: '先选食物' })).toBeDisabled()

  await page.getByRole('button', { name: '新建食物' }).click()
  const sheet = page.getByRole('dialog', { name: '新建食物' })
  await sheet.getByLabel('名称').fill('希腊酸奶')
  await sheet.getByLabel('每份克数').fill('150')
  await sheet.getByLabel('蛋白质 g').fill('15')
  await sheet.getByLabel('热量 kcal').fill('100')
  await sheet.getByRole('button', { name: '加入这餐' }).click()
  await expect(sheet).toBeHidden()

  await page.getByRole('button', { name: '加一份希腊酸奶' }).click()
  await page.getByRole('button', { name: /^记入.* · 1 项 · 30 g$/ }).click()
  await expect(page).toHaveURL(/\/food\/?$/)
  const meal = page.getByRole('listitem').filter({ hasText: '200 kcal' })
  await expect(meal).toContainText('希腊酸奶')
  await expect(meal).toContainText('蛋白质 30 g')

  // Two portions were logged, so the food comes back as last time's 300 g.
  await page.getByRole('link', { name: '手动添加' }).click()
  await expect(page.getByText('300 g · 蛋白质 30 g · 200 kcal').first()).toBeVisible()
  await page.getByRole('button', { name: '加一份希腊酸奶' }).first().click()
  await expect(page.getByRole('button', { name: /^记入.* · 1 项 · 30 g$/ })).toBeEnabled()
})

test('a meal forgotten yesterday is logged from that day and counts for it', async ({ page }) => {
  await page.goto('/food')
  await page.getByRole('button', { name: '前一天' }).click()
  await expect(page.getByText('这一天没有记录饮食。')).toBeVisible()
  await expect(page.getByText(/^补记到 /)).toBeVisible()
  await page.getByRole('link', { name: '手动添加' }).click()
  await expect(page).toHaveURL(/\/food\/add\/?#\d{4}-\d{2}-\d{2}$/)
  await expect(page.getByText(/^补记到 /)).toBeVisible()

  await page.getByRole('button', { name: '新建食物' }).click()
  const sheet = page.getByRole('dialog', { name: '新建食物' })
  await sheet.getByLabel('名称').fill('烤鸡胸')
  await sheet.getByLabel('每份克数').fill('120')
  await sheet.getByLabel('蛋白质 g').fill('36')
  await sheet.getByLabel('热量 kcal').fill('190')
  await sheet.getByRole('button', { name: '加入这餐' }).click()
  await expect(sheet).toBeHidden()
  await page.getByRole('button', { name: /^记入.* · 1 项 · 36 g$/ }).click()

  // Back on the same day, with the meal; today stays empty.
  await expect(page).toHaveURL(/\/food\/?#\d{4}-\d{2}-\d{2}$/)
  await expect(page.getByRole('listitem').filter({ hasText: '烤鸡胸' })).toBeVisible()
  await page.getByRole('button', { name: '后一天' }).click()
  await expect(page.getByText('今天还没有记录饮食。')).toBeVisible()
})

// The prerendered day buttons show before React attaches their handlers (L-028).
test('the previous day opens even when tapped as soon as its button shows', async ({ page }) => {
  await delayScripts(page)
  await page.goto('/food', { waitUntil: 'commit' })
  await page.getByRole('button', { name: '前一天' }).click()
  await expect(page.getByText('这一天没有记录饮食。')).toBeVisible()
})

// ROADMAP M3-11: a search also lists the bundled food table, one tap adding a serving.
test('a search finds a food table entry, and one tap adds its serving', async ({ page }) => {
  await page.goto('/food/add')
  const tabs = page.getByRole('navigation', { name: '主导航' })
  await expect(tabs).toBeVisible()
  await page.getByRole('searchbox', { name: '搜索食物' }).fill('烤鸡胸肉')
  // While typing, the tab bar gives its room to the results (bw, 2026-11-23).
  await expect(tabs).toBeHidden()
  await expect(page.getByRole('heading', { name: '食物库' })).toBeVisible()
  await expect(page.getByText('120 g · 蛋白质 37 g · 198 kcal').first()).toBeVisible()
  await page.getByRole('button', { name: '加一份烤鸡胸肉', exact: true }).click()

  // The chosen serving stays in view once the search is cleared.
  await page.getByRole('searchbox', { name: '搜索食物' }).fill('')
  await expect(page.getByRole('button', { name: '减一份烤鸡胸肉', exact: true })).toBeVisible()
  await page.getByRole('button', { name: /^记入.* · 1 项 · 37 g$/ }).click()
  await expect(page).toHaveURL(/\/food\/?$/)
  await expect(page.getByRole('listitem').filter({ hasText: '198 kcal' })).toContainText('烤鸡胸肉')
})

// ROADMAP M3-18: a food is found by the names people use, the plain one first.
test('a search takes an everyday name and lists the plain food first', async ({ page }) => {
  await page.goto('/food/add')
  const search = page.getByRole('searchbox', { name: '搜索食物' })
  const first = page.getByRole('main').getByRole('listitem').first()
  await search.fill('豆漿')
  await expect(first).toContainText('豆奶')
  await search.fill('eggs')
  await expect(first).toContainText('鸡蛋')
})

// ROADMAP M3-12: a food table entry is edited from its name, used from then on,
// and restored to the shipped figures.
test('an edited food table entry is used from then on and can be restored', async ({ page }) => {
  await page.goto('/food/add')
  await page.getByRole('searchbox', { name: '搜索食物' }).fill('乳清蛋白粉')
  await expect(page.getByText('1 勺 · 31 g · 蛋白质 24 g · 109 kcal')).toBeVisible()
  await page.getByRole('button', { name: '填乳清蛋白粉吃了多少' }).click()
  // Editing the food is the last row of the sheet that takes the amount.
  const editFood = page
    .getByRole('dialog', { name: '乳清蛋白粉' })
    .getByRole('button', { name: /^编辑食物/ })
  await editFood.click()

  const sheet = page.getByRole('dialog', { name: '编辑食物' })
  await sheet.getByRole('textbox', { name: '第 1 个份量的克数' }).fill('35')
  await sheet.getByRole('textbox', { name: '热量 kcal' }).fill('130')
  await expect(sheet.getByText('每 100 g：蛋白质 69.1 g · 371 kcal')).toBeVisible()
  await sheet.getByRole('button', { name: '保存' }).click()
  await expect(sheet).toBeHidden()

  // Once the search is cleared the edit is listed under the user's foods.
  await page.getByRole('searchbox', { name: '搜索食物' }).fill('')
  const mine = page.getByRole('list').filter({ hasText: '已修改' })
  await expect(mine).toContainText('1 勺 · 35 g · 蛋白质 24 g · 130 kcal')

  await page.getByRole('button', { name: '填乳清蛋白粉吃了多少' }).click()
  await editFood.click()
  await sheet.getByRole('button', { name: '恢复默认数据' }).click()
  await sheet.getByRole('button', { name: '再点一次恢复默认' }).click()
  await expect(sheet).toBeHidden()
  await expect(page.getByText('已修改')).toBeHidden()
})

// ROADMAP M3-16: a tap on a food takes how much of it was eaten.
test('300 g of a food usually eaten as 480 g is logged without changing the food', async ({
  page,
}) => {
  await page.goto('/food/add')
  await expect(page.getByRole('searchbox')).toBeVisible()
  await seedLunches(page, { name: '咖喱鸡饭', grams: 480, proteinG: 24, kcal: 720 })
  await page.reload()
  const row = page.getByRole('listitem').filter({ hasText: '咖喱鸡饭' })
  await expect(row).toContainText('480 g · 蛋白质 24 g · 720 kcal')

  await page.getByRole('button', { name: '填咖喱鸡饭吃了多少' }).click()
  const sheet = page.getByRole('dialog', { name: '咖喱鸡饭' })
  const grams = sheet.getByRole('textbox', { name: '咖喱鸡饭的克数' })
  await expect(grams).toHaveValue('480')
  // The tap on the button both ends the typing and takes the amount.
  await grams.fill('300')
  await sheet.getByRole('button', { name: '加入这餐' }).click()
  await expect(sheet).toBeHidden()
  await expect(row).toContainText('300 g · 蛋白质 15 g · 450 kcal')

  // Plus and minus count portions of that amount; the last minus gives back the usual one.
  const save = (protein: number) =>
    page.getByRole('button', { name: new RegExp(`^记入.* · 1 项 · ${String(protein)} g$`) })
  await page.getByRole('button', { name: '加一份咖喱鸡饭' }).click()
  await expect(save(30)).toBeEnabled()
  const less = page.getByRole('button', { name: '减一份咖喱鸡饭' })
  await less.click()
  await expect(save(15)).toBeEnabled()
  await less.click()
  await expect(less).toBeHidden()
  await expect(row).toContainText('480 g · 蛋白质 24 g · 720 kcal')

  // The stepper reaches an amount too, and a chosen food opens on what is chosen.
  await page.getByRole('button', { name: '填咖喱鸡饭吃了多少' }).click()
  await grams.fill('310')
  await grams.press('Enter')
  await sheet.getByRole('button', { name: '加入这餐' }).click()
  await expect(sheet).toBeHidden()
  await page.getByRole('button', { name: '填咖喱鸡饭吃了多少' }).click()
  await expect(grams).toHaveValue('310')
  await sheet.getByRole('button', { name: '减少咖喱鸡饭' }).click()
  await expect(grams).toHaveValue('300')
  await expect(sheet.getByText('450', { exact: true })).toBeVisible()
  await sheet.getByRole('button', { name: '更新这餐' }).click()
  await expect(sheet).toBeHidden()

  await save(15).click()
  await expect(page).toHaveURL(/\/food\/?$/)
  await expect(page.getByRole('listitem').filter({ hasText: '450 kcal' })).toContainText('咖喱鸡饭')
})

test("a food's named serving is one tap in its amount sheet", async ({ page }) => {
  await page.goto('/food/add')
  await page.getByRole('searchbox', { name: '搜索食物' }).fill('乳清蛋白粉')
  await page.getByRole('button', { name: '填乳清蛋白粉吃了多少' }).click()
  const sheet = page.getByRole('dialog', { name: '乳清蛋白粉' })
  const grams = sheet.getByRole('textbox', { name: '乳清蛋白粉的克数' })
  const scoop = sheet.getByRole('button', { name: '1 勺 · 31 g' })
  await expect(scoop).toHaveAttribute('aria-pressed', 'true')
  await sheet.getByRole('button', { name: '增加乳清蛋白粉' }).click()
  await expect(scoop).toHaveAttribute('aria-pressed', 'false')
  await scoop.click()
  await expect(grams).toHaveValue('31')

  // 1,500 g would hold more protein than a meal item can, so it is not taken.
  await grams.fill('1500')
  await grams.press('Enter')
  await expect(grams).toHaveValue('31')

  // Going to edit the food and back keeps the amount.
  await sheet.getByRole('button', { name: '增加乳清蛋白粉' }).click()
  await sheet.getByRole('button', { name: /^编辑食物/ }).click()
  await page.getByRole('dialog', { name: '编辑食物' }).getByRole('button', { name: '返回' }).click()
  await expect(grams).toHaveValue('41')
  await scoop.click()
  await sheet.getByRole('button', { name: '加入这餐' }).click()
  await expect(sheet).toBeHidden()
  await expect(page.getByText('1 勺 · 31 g · 蛋白质 24 g · 109 kcal')).toBeVisible()
  await expect(page.getByRole('button', { name: /^记入.* · 1 项 · 24 g$/ })).toBeEnabled()
})

// The prerendered dock shows before React attaches its handlers (L-028).
test('"新建食物" opens its sheet even when tapped as soon as it shows', async ({ page }) => {
  await delayScripts(page)
  await page.goto('/food/add', { waitUntil: 'commit' })
  await page.getByRole('button', { name: '新建食物' }).click()
  await expect(page.getByRole('dialog', { name: '新建食物' }).getByLabel('名称')).toBeVisible()
})

// Two earlier days on which a food was eaten, written straight into IndexedDB:
// with today's meal that makes the three days a food needs to count as frequent.
async function seedEarlierMeals(page: Page, name: string) {
  await page.evaluate(
    (food) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('gainframe')
        open.onerror = () => {
          reject(new Error('IndexedDB did not open'))
        }
        open.onsuccess = () => {
          const transaction = open.result.transaction(['meals', 'mealItems'], 'readwrite')
          for (const daysAgo of [1, 2]) {
            const at = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000)
            const base = {
              userId: null,
              createdAt: at.toISOString(),
              updatedAt: at.toISOString(),
              deletedAt: null,
            }
            const mealId = crypto.randomUUID()
            transaction.objectStore('meals').put({
              ...base,
              id: mealId,
              eatenAt: at.toISOString(),
              localDate: at.toLocaleDateString('en-CA'),
              mealType: 'lunch',
              name: null,
              photoKey: null,
            })
            transaction.objectStore('mealItems').put({
              ...base,
              id: crypto.randomUUID(),
              mealId,
              position: 0,
              name: food,
              grams: 100,
              proteinG: 31,
              kcal: 165,
              source: 'manual',
              aiRaw: null,
            })
          }
          transaction.oncomplete = () => {
            open.result.close()
            resolve()
          }
        }
      }),
    name,
  )
}

// Drags a row left with touch pointer events, as a finger would. Playwright's
// mouse in emulated WebKit ends a drag with a click, which a finger does not.
async function swipeLeft(row: Locator, distance: number) {
  await row.evaluate((element, dx) => {
    const box = element.getBoundingClientRect()
    const y = box.top + box.height / 2
    const startX = box.right - 20
    const event = (type: string, x: number) =>
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        pointerId: 1,
        pointerType: 'touch',
        isPrimary: true,
        clientX: x,
        clientY: y,
      })
    element.dispatchEvent(event('pointerdown', startX))
    for (let step = 1; step <= 10; step += 1) {
      window.dispatchEvent(event('pointermove', startX - (dx * step) / 10))
    }
    window.dispatchEvent(event('pointerup', startX - dx))
  }, distance)
}

test('a frequent food is logged in one tap and undone, and a meal is edited and swiped away', async ({
  page,
}) => {
  await page.goto('/food/add')
  await page.getByRole('button', { name: '新建食物' }).click()
  const sheet = page.getByRole('dialog', { name: '新建食物' })
  await sheet.getByLabel('名称').fill('鸡胸肉')
  await sheet.getByLabel('每份克数').fill('100')
  await sheet.getByLabel('蛋白质 g').fill('31')
  await sheet.getByLabel('热量 kcal').fill('165')
  await sheet.getByRole('button', { name: '加入这餐' }).click()
  await page.getByRole('button', { name: /^记入/ }).click()
  await expect(page).toHaveURL(/\/food\/?$/)
  const meals = page.getByRole('list').filter({ hasText: '鸡胸肉' }).last()
  await expect(meals.getByRole('listitem')).toHaveCount(1)

  // Eaten on one day only, the food is not frequent yet: the row stays hidden.
  await expect(page.getByRole('heading', { name: '常吃' })).toBeHidden()
  await seedEarlierMeals(page, '鸡胸肉')
  // Now frequent, it is listed under "常吃" only, not again under "最近".
  await page.goto('/food/add')
  await expect(page.getByRole('heading', { name: '常吃' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '最近' })).toBeHidden()
  await expect(page.getByRole('listitem').filter({ hasText: '鸡胸肉' })).toHaveCount(1)
  await page.goto('/food')

  await page.getByRole('button', { name: '记一份鸡胸肉' }).click()
  await expect(page.getByText('已记入 鸡胸肉')).toBeVisible()
  await expect(meals.getByRole('listitem')).toHaveCount(2)
  await page.getByRole('button', { name: '撤销' }).click()
  await expect(meals.getByRole('listitem')).toHaveCount(1)

  await meals.getByRole('button').first().click()
  const meal = page.getByRole('dialog', { name: '鸡胸肉' })
  await meal.getByRole('button', { name: '增加鸡胸肉' }).click()
  await expect(meal.getByRole('textbox', { name: '鸡胸肉的克数' })).toHaveValue('110')
  await expect(meal.getByRole('textbox', { name: '鸡胸肉的蛋白质 g' })).toHaveValue('34.1')

  // A figure corrected by hand is kept, and the day's protein follows it.
  const protein = meal.getByRole('textbox', { name: '鸡胸肉的蛋白质 g' })
  await protein.fill('40')
  await protein.press('Enter')
  await expect(protein).toHaveValue('40')
  await meal.getByRole('button', { name: '关闭' }).click()
  await expect(meals.getByText('蛋白质 40 g')).toBeVisible()

  await expect(meal).toBeHidden()
  await swipeLeft(meals.getByRole('button').first(), 140)
  await meals.getByText('删除', { exact: true }).click()
  await expect(page.getByText('今天还没有记录饮食。')).toBeVisible()
})

// A food eaten at lunch on each of the three days before today.
async function seedLunches(
  page: Page,
  food: { name: string; grams: number; proteinG: number; kcal: number },
) {
  const now = Date.now()
  const base = { userId: null, deletedAt: null }
  const meals = []
  const items = []
  for (let ago = 1; ago <= 3; ago += 1) {
    const at = new Date(now - ago * DAY_MS)
    const instant = at.toISOString()
    const mealId = uuidv7(at.getTime())
    meals.push({
      ...base,
      id: mealId,
      createdAt: instant,
      updatedAt: instant,
      eatenAt: instant,
      localDate: at.toLocaleDateString('en-CA'),
      mealType: 'lunch',
      name: null,
      photoKey: null,
    })
    items.push({
      ...base,
      id: uuidv7(at.getTime() + 1),
      createdAt: instant,
      updatedAt: instant,
      mealId,
      position: 0,
      ...food,
      source: 'manual',
      aiRaw: null,
    })
  }
  await put(page, { meals, mealItems: items })
}

test('Today suggests habit foods for the protein gap and logs one in one tap', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
  // Three days in a row make it a habit.
  await seedLunches(page, { name: '鸡胸肉', grams: 100, proteinG: 31, kcal: 165 })
  await page.reload()
  await page.getByRole('button', { name: '设定每日目标' }).click()
  await page.getByRole('dialog', { name: '每日目标' }).getByRole('button', { name: '关闭' }).click()
  await expect(page.getByText('用你常吃的补上')).toBeHidden()

  // One tap takes the shown targets as they are (M7-92): 140 g, nothing eaten today.
  await page.getByRole('button', { name: '设定每日目标' }).click()
  const targets = page.getByRole('dialog', { name: '每日目标' })
  await targets.getByRole('button', { name: '用这个目标' }).click()
  // The closing sheet also shows 140 until it has left.
  await expect(targets).toBeHidden()
  await expect(page.getByText('用你常吃的补上')).toBeVisible()
  await expect(page.getByText('140', { exact: true })).toBeVisible()
  await expect(page.getByText(/还差 109 g$/)).toBeVisible()

  await page.getByRole('button', { name: '记一份鸡胸肉' }).click()
  await expect(page.getByText('109', { exact: true })).toBeVisible()
})

test('the calculator fills the daily targets from a few answers', async ({ page }) => {
  await page.goto('/food')
  await page.getByRole('button', { name: '设定每日目标' }).click()
  const sheet = page.getByRole('dialog', { name: '每日目标' })
  await sheet.getByRole('button', { name: /^帮我算/ }).click()

  // A man of 22 and 170 cm, the calculator's start, at 62 kg: resting energy
  // 1,578 × 1.55 + 300 = 2,746, to the nearest 50; 62 kg × 2.0 g = 124, to the nearest 5.
  const weight = sheet.getByRole('textbox', { name: '体重 · 公斤' })
  await weight.click()
  await weight.fill('62')
  await weight.press('Enter')
  await expect(sheet.getByText('蛋白质 125 g')).toBeVisible()
  await expect(sheet.getByText('热量 2,750 kcal')).toBeVisible()
  await expect(sheet.getByText('热量 = 基础代谢 1,578 × 活动系数 1.55 +300 kcal')).toBeVisible()

  await sheet.getByRole('button', { name: '减脂' }).click()
  await expect(sheet.getByText('热量 2,050 kcal')).toBeVisible()
  await sheet.getByRole('button', { name: '增肌' }).click()
  await sheet.getByRole('button', { name: '用这个目标' }).click()

  await expect(sheet.getByRole('textbox', { name: '蛋白质目标（克）' })).toHaveValue('125')
  await expect(sheet.getByRole('textbox', { name: '热量目标（kcal）' })).toHaveValue('2750')
  await sheet.getByRole('button', { name: '关闭' }).click()
  await expect(page.getByRole('button', { name: '修改每日目标' })).toContainText('0 / 125 g')

  // The answers are kept: the calculator opens again where they were left.
  await page.getByRole('button', { name: '修改每日目标' }).click()
  await sheet.getByRole('button', { name: /^帮我算/ }).click()
  await expect(sheet.getByRole('textbox', { name: '体重 · 公斤' })).toHaveValue('62')
})

test('a protein target in g/kg follows the latest weigh-in', async ({ page }) => {
  await page.goto('/food')
  await page.getByRole('button', { name: '设定每日目标' }).click()
  const sheet = page.getByRole('dialog', { name: '每日目标' })
  // Before any weigh-in there is no weight to multiply by, so no choice.
  await expect(sheet.getByRole('button', { name: '克/公斤体重' })).toHaveCount(0)

  // The calculator stores 62 kg as the first weigh-in and 125 g a day.
  await sheet.getByRole('button', { name: /^帮我算/ }).click()
  const weight = sheet.getByRole('textbox', { name: '体重 · 公斤' })
  await weight.click()
  await weight.fill('62')
  await weight.press('Enter')
  await sheet.getByRole('button', { name: '用这个目标' }).click()

  // 125 g at 62 kg is 2.0 g/kg, which is 124 g; one tap up is 2.1 g/kg, 130 g.
  await sheet.getByRole('button', { name: '克/公斤体重' }).click()
  const perKg = sheet.getByRole('textbox', { name: '蛋白质目标（克/公斤体重）' })
  await expect(perKg).toHaveValue('2.0')
  await expect(sheet.getByText('按最近一次称重 62 kg，每天 124 g')).toBeVisible()
  await sheet.getByRole('button', { name: '提高蛋白质目标' }).click()
  await expect(perKg).toHaveValue('2.1')
  await expect(sheet.getByText('按最近一次称重 62 kg，每天 130 g')).toBeVisible()
  await sheet.getByRole('button', { name: '关闭' }).click()
  await expect(page.getByRole('button', { name: '修改每日目标' })).toContainText('0 / 130 g')

  // Back to grams a day keeps today's grams.
  await page.getByRole('button', { name: '修改每日目标' }).click()
  await sheet.getByRole('button', { name: '克/天', exact: true }).click()
  await expect(sheet.getByRole('textbox', { name: '蛋白质目标（克）' })).toHaveValue('130')
})

test('with a body fat reading the calculator can estimate from lean mass', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
  const at = new Date(Date.now() - DAY_MS)
  const instant = at.toISOString()
  await put(page, {
    bodyMetrics: [
      {
        id: uuidv7(at.getTime()),
        userId: null,
        createdAt: instant,
        updatedAt: instant,
        deletedAt: null,
        measuredAt: instant,
        localDate: at.toLocaleDateString('en-CA'),
        weightKg: 62,
        bodyFatPct: 12,
        skeletalMuscleKg: null,
        fatMassKg: null,
        source: 'manual',
      },
    ],
  })
  await page.goto('/food')
  await page.getByRole('button', { name: '设定每日目标' }).click()
  const sheet = page.getByRole('dialog', { name: '每日目标' })
  await sheet.getByRole('button', { name: /^帮我算/ }).click()
  await expect(sheet.getByText('热量 2,750 kcal')).toBeVisible()

  // 62 kg at 12% is 54.6 kg lean: 370 + 21.6 × 54.56 = 1,548;
  // 1,548 × 1.55 + 300 = 2,699, to the nearest 50.
  await sheet.getByRole('button', { name: '按去脂体重' }).click()
  await expect(sheet.getByText('基础代谢 = 370 + 21.6 × 去脂体重 54.6 kg')).toBeVisible()
  await expect(sheet.getByText('热量 2,700 kcal')).toBeVisible()
  await expect(sheet.getByText(/体脂 12%/)).toBeVisible()
})

// The AI features are offered only to members of the AI group ("Who can use
// AI" in docs/ai.md). For everyone else the Food tab and the manual screen leave
// their AI entries out, without a word about access: the coach row on Today is
// the one place that offers it (M7-21).
async function expectNoAiOffer(page: Page) {
  const manual = page.getByRole('link', { name: '手动添加' })
  await expect(manual).toBeVisible()
  await expect(page.getByLabel('拍照')).toHaveCount(0)
  await expect(page.getByText(/管理员/)).toHaveCount(0)
  // The manual entry takes the space of both buttons.
  const [button, row] = await Promise.all([
    manual.boundingBox(),
    manual.locator('..').boundingBox(),
  ])
  expect(button?.width).toBeCloseTo(row?.width ?? 0, 0)

  await manual.click()
  await expect(page.getByRole('searchbox')).toBeVisible()
  await expect(page.getByRole('button', { name: /写一句话来记/ })).toHaveCount(0)
  await expect(page.getByText(/管理员/)).toHaveCount(0)
}

test('without AI access the Food tab offers only the manual entry', async ({ page }) => {
  await page.goto('/food')
  await expectNoAiOffer(page)

  await page.goto('/food')
  await signInAs(page, [])
  await expectNoAiOffer(page)
})

test('the sample keeps its AI answers but offers no AI entry on the Food tab', async ({ page }) => {
  await trackReads(page)
  await page.goto('/')
  await page.getByRole('button', { name: '看示例数据' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
  // The sample's cards land above the link one after the other (L-114).
  await dataLoaded(page)
  await page.getByRole('link', { name: /^教练/ }).click()
  await expect(page.getByRole('article').first().getByText('AI', { exact: true })).toBeVisible()

  await page.goto('/food')
  await expectNoAiOffer(page)
})

test('with AI access the Food tab offers the photo and the sentence', async ({ page }) => {
  await page.goto('/food')
  await signInAs(page, ['ai'])
  await expect(page.getByLabel('拍照')).toBeEnabled()
  await page.getByRole('link', { name: '手动添加' }).click()
  await expect(page.getByRole('button', { name: /写一句话来记/ })).toBeEnabled()
})

// ROADMAP M3-06: a photo chosen on the Food tab opens the estimate screen,
// shrunk on the device. This build has no sign-in, so the screen explains why
// an account is needed and offers the manual screen instead.
test('a meal photo opens the estimate screen, which asks to sign in first', async ({ page }) => {
  await page.goto('/food')
  await signInAs(page, ['ai'])
  await page
    .getByLabel('拍照')
    .setInputFiles({ name: 'meal.png', mimeType: 'image/png', buffer: mealPhoto })
  await expect(page).toHaveURL(/\/food\/photo\/?$/)
  await expect(page.getByRole('img', { name: '这餐的照片' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '登录后才能用 AI 估算' })).toBeVisible()
  await expect(page.getByRole('link', { name: '登录' })).toBeVisible()
  await page.getByRole('link', { name: '不等了，手动输入' }).click()
  await expect(page).toHaveURL(/\/food\/add\/?$/)
})

// ROADMAP M3-10: a food the search does not find is described in a sentence;
// the search text starts the description. Without sign-in the estimate
// explains why an account is needed.
test('a food missing from the search can be described for an AI estimate', async ({ page }) => {
  await page.goto('/food/add')
  await signInAs(page, ['ai'])
  await page.getByRole('searchbox', { name: '搜索食物' }).fill('妈妈煮的咖喱鸡')
  await page.getByRole('button', { name: /写一句话来记/ }).click()
  await expect(page).toHaveURL(/\/food\/describe\/?$/)
  const description = page.getByRole('textbox', { name: '吃了什么？' })
  await expect(description).toHaveValue('妈妈煮的咖喱鸡')
  await page.getByRole('button', { name: '估算', exact: true }).click()
  await expect(page.getByRole('heading', { name: '登录后才能用 AI 估算' })).toBeVisible()
  await expect(page.getByRole('link', { name: '登录' })).toBeVisible()
})

// ROADMAP M3-03: a photo taken offline waits on the device and is estimated
// once the app is online again (unit tests in photo-queue.test.ts). Here its
// estimate has arrived: the Food tab lists it as not counted yet, and
// confirming it logs the meal at the time the photo was taken.
test('a photo kept offline is confirmed from the Food tab once estimated', async ({ page }) => {
  await page.goto('/food')
  await expect(page.getByText('今天还没有记录饮食。')).toBeVisible()
  await keepEstimatedPhoto(page, new Date(Date.now() - 60_000))
  const kept = page.getByRole('link', { name: /估算好了，点开确认/ })
  await expect(kept).toContainText('晚餐')
  await expect(kept).toContainText('还没计入')
  await kept.click()
  await expect(page).toHaveURL(/\/food\/photo\/?#/)
  await expect(page.getByRole('img', { name: '这餐的照片' })).toBeVisible()
  await page.getByRole('button', { name: '记入晚餐' }).click()
  await expect(page).toHaveURL(/\/food\/?$/)
  const logged = page.getByRole('button', { name: /晚餐 · AI Nasi lemak 蛋白质 18/ })
  await expect(logged).toBeVisible()
  await expect(page.getByText('待估算', { exact: true })).toHaveCount(0)

  // After saving, the meal sheet still shows what the estimate said.
  await logged.click()
  const meal = page.getByRole('dialog', { name: 'Nasi lemak' })
  await expect(meal).toContainText('把握中')
  await expect(meal.getByText('AI 看到的：nasi lemak with egg')).toBeVisible()
  await expect(meal.getByText('油和酱：正常')).toBeVisible()
  await expect(meal.getByText(/AI 原估/)).toHaveCount(0)
  await meal.getByRole('button', { name: '增加Nasi lemak' }).click()
  await expect(meal.getByText('AI 看到的：nasi lemak with egg · AI 原估 300 g')).toBeVisible()
})

// ROADMAP M3-17: the photo missed a food, which is added on the same screen as
// the user's own entry.
test('a food the photo missed is added to its estimate and logged with it', async ({ page }) => {
  await page.goto('/food')
  await expect(page.getByText('今天还没有记录饮食。')).toBeVisible()
  await keepEstimatedPhoto(page, new Date(Date.now() - 60_000))
  await page.getByRole('link', { name: /估算好了，点开确认/ }).click()

  const add = page.getByRole('button', { name: '加一样食物' })
  const sheet = page.getByRole('dialog', { name: '加一样食物' })
  await add.click()
  await expect(sheet).toContainText('搜索漏掉的食物，点一下就加进这餐。')
  await sheet.getByRole('searchbox', { name: '搜索食物' }).fill('烤鸡胸肉')
  await sheet
    .getByRole('button', { name: /烤鸡胸肉/ })
    .first()
    .click()
  await expect(sheet).toBeHidden()

  // The added row has the usual portion and its stepper, and no AI confidence.
  const row = page.getByRole('main').getByRole('listitem').filter({ hasText: '烤鸡胸肉' })
  await expect(row).toContainText('蛋白质 37 g · 198 kcal')
  await expect(row.getByRole('textbox')).toHaveValue('120')
  await expect(row).not.toContainText('把握')
  // More oil belongs to the estimated food only.
  await page.getByRole('button', { name: '多', exact: true }).click()
  await expect(page.getByText('油和酱 +81 kcal')).toBeVisible()
  await expect(row).toContainText('198 kcal')

  // A food in no list is typed from its label.
  await add.click()
  await sheet.getByRole('searchbox', { name: '搜索食物' }).fill('zzz')
  await sheet.getByRole('button', { name: '新建“zzz”' }).click()
  const form = page.getByRole('dialog', { name: '新建食物' })
  await form.getByRole('textbox', { name: '名称' }).fill('妈妈的汤')
  await form.getByRole('textbox', { name: '每份克数' }).fill('200')
  await form.getByRole('textbox', { name: '蛋白质 g' }).fill('5')
  await form.getByRole('textbox', { name: '热量 kcal' }).fill('60')
  await form.getByRole('button', { name: '加入这餐' }).click()
  await expect(form).toBeHidden()
  await page.getByRole('button', { name: '去掉妈妈的汤' }).click()
  await expect(page.getByRole('button', { name: '去掉妈妈的汤' })).toHaveCount(0)

  await page.getByRole('button', { name: '记入晚餐' }).click()
  await expect(page).toHaveURL(/\/food\/?$/)
  await page.getByRole('button', { name: /晚餐 · AI Nasi lemak/ }).click()
  const meal = page.getByRole('dialog', { name: 'Nasi lemak' })
  const items = meal.getByRole('listitem')
  await expect(items).toHaveCount(2)
  await expect(items.first()).toContainText('把握中')
  await expect(items.last()).toContainText('烤鸡胸肉')
  await expect(items.last()).not.toContainText('AI')
})

test('a photo confirmed on a later day names the day it counts for', async ({ page }) => {
  await page.goto('/food')
  await page.getByRole('button', { name: '设定每日目标' }).click()
  const sheet = page.getByRole('dialog', { name: '每日目标' })
  await expect(sheet.getByRole('button', { name: /帮我算/ })).toBeVisible()
  await sheet.getByRole('button', { name: '提高蛋白质目标' }).click()
  await expect(sheet.getByRole('textbox', { name: '蛋白质目标（克）' })).toHaveValue('145')
  await sheet.getByRole('button', { name: '关闭' }).click()
  await expect(page.getByRole('button', { name: '修改每日目标' })).toContainText('0 / 145 g')

  const takenAt = new Date()
  takenAt.setDate(takenAt.getDate() - 1)
  await keepEstimatedPhoto(page, takenAt)
  await page.getByRole('button', { name: '前一天' }).click()
  await page.getByRole('link', { name: /估算好了，点开确认/ }).click()
  const day = `${String(takenAt.getMonth() + 1)}月${String(takenAt.getDate())}日`
  await expect(page.getByText(`记入后${day}的蛋白质 18 / 145 g，还差 127 g`)).toBeVisible()
})

test('two taps before the targets are read again both count', async ({ page }) => {
  await page.goto('/food')
  await page.getByRole('button', { name: '设定每日目标' }).click()
  const sheet = page.getByRole('dialog', { name: '每日目标' })
  // The calculator row appears once the stored targets are read.
  await expect(sheet.getByRole('button', { name: /帮我算/ })).toBeVisible()
  // Both clicks run in one task, so no read can happen between them.
  const tapTwice = (name: string) =>
    sheet.getByRole('button', { name }).evaluate((button: HTMLElement) => {
      button.click()
      button.click()
    })
  await tapTwice('提高蛋白质目标')
  await expect(sheet.getByRole('textbox', { name: '蛋白质目标（克）' })).toHaveValue('150')
  await tapTwice('提高热量目标')
  await expect(sheet.getByRole('textbox', { name: '热量目标（kcal）' })).toHaveValue('2900')
})

test('the add-food buttons stand on the tab bar while the list is short', async ({ page }) => {
  await page.goto('/food/add')
  const dock = page.locator('.screen-dock-band')
  await expect(dock).toBeVisible()
  // One food of the user's own takes the place of the everyday foods.
  await seedLunches(page, { name: '咖喱鸡饭', grams: 480, proteinG: 24, kcal: 720 })
  await page.reload()
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(1)
  await expect(dock).toBeVisible()
  const [box, bar] = await Promise.all([
    dock.boundingBox(),
    page.getByRole('navigation', { name: '主导航' }).boundingBox(),
  ])
  if (!box || !bar) throw new Error('the dock or the tab bar has no box')
  expect(Math.abs(box.y + box.height - bar.y)).toBeLessThanOrEqual(1)
  const scrolls = await page.evaluate(
    () => document.documentElement.scrollHeight - document.documentElement.clientHeight,
  )
  expect(scrolls, 'the page does not scroll').toBe(0)
})
