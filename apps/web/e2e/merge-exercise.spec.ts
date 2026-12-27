import { expect, type Page, test } from '@playwright/test'

// An exercise of the user's own that repeats a built-in one is merged into it,
// or deleted, from the library (ROADMAP M1-35).
test.use({ locale: 'zh-CN' })

const sheet = (page: Page) => page.getByRole('dialog')

async function createExercise(page: Page, name: string) {
  await page.goto('/workout/exercises')
  await page.getByRole('searchbox').fill(name)
  await page.getByRole('button', { name: `新建“${name}”` }).click()
  await sheet(page).getByRole('button', { name: '胸', exact: true }).click()
  await sheet(page).getByRole('button', { name: '保存' }).click()
  await expect(sheet(page)).toBeHidden()
}

async function logOneSet(page: Page, name: string) {
  await page.goto('/workout')
  await page.getByRole('button', { name: '开始训练' }).click()
  await page.getByRole('button', { name: '添加动作' }).click()
  await page.getByRole('searchbox').fill(name)
  await sheet(page)
    .getByRole('button', { name: new RegExp(`^${name}`) })
    .first()
    .click()
  await expect(sheet(page)).toBeHidden()
  const weight = page.getByRole('textbox', { name: '第 1 组重量' })
  await weight.fill('60')
  await weight.press('Enter')
  await expect(weight).toHaveValue('60')
  await page.getByRole('main').getByRole('button', { name: '完成第 1 组' }).last().click()
  await expect(page.getByRole('button', { name: '取消完成第 1 组' })).toBeVisible()
}

async function openOwn(page: Page, name: string) {
  await page.goto('/workout/exercises')
  await page.getByRole('searchbox').fill(name)
  await page
    .getByRole('list', { name: '动作' })
    .getByRole('button', { name: new RegExp(`^${name}`) })
    .click()
  await expect(sheet(page).getByRole('button', { name: '删除这个动作' })).toBeVisible()
}

test("an exercise of one's own is merged into the one it repeats", async ({ page }) => {
  await createExercise(page, '我的卧推')
  await openOwn(page, '我的卧推')
  // Nothing to move yet.
  await expect(sheet(page).getByRole('button', { name: '合并到另一个动作' })).toHaveCount(0)
  await logOneSet(page, '我的卧推')

  await openOwn(page, '我的卧推')
  await sheet(page).getByRole('button', { name: '合并到另一个动作' }).click()
  const row = sheet(page).getByRole('button', { name: /^杠铃卧推/ })
  const rowBox = await row.boundingBox()
  await row.click()
  await expect(sheet(page)).toContainText('「我的卧推」的 1 次训练会改成「杠铃卧推」')
  const confirm = sheet(page).getByRole('button', { name: '确认合并 1 次训练' })
  // A double tap on the row must not confirm what cannot be undone.
  const confirmBox = await confirm.boundingBox()
  if (rowBox === null || confirmBox === null) throw new Error('no box')
  expect(confirmBox.y + confirmBox.height).toBeLessThanOrEqual(rowBox.y)
  await confirm.click()

  // The sheet goes on to the exercise that now holds the sets.
  await expect(sheet(page).getByRole('heading', { name: '杠铃卧推' })).toBeVisible()
  await expect(sheet(page).getByRole('link', { name: '看力量变化' })).toBeVisible()
  await page.goto('/workout/session')
  await expect(page.getByRole('heading', { name: '杠铃卧推', exact: true })).toBeVisible()
  await page.goto('/workout/exercises')
  await page.getByRole('searchbox').fill('我的卧推')
  await expect(page.getByText('没有找到“我的卧推”。')).toBeVisible()
})

test('a deleted exercise leaves the library and keeps its name in the workout', async ({
  page,
}) => {
  await createExercise(page, '我的卧推')
  await logOneSet(page, '我的卧推')
  await openOwn(page, '我的卧推')
  await sheet(page).getByRole('button', { name: '删除这个动作' }).click()
  await sheet(page).getByRole('button', { name: '确认删除（1 次训练的记录和名字保留）' }).click()
  await expect(sheet(page)).toBeHidden()
  await expect(page.getByText('没有找到“我的卧推”。')).toBeVisible()
  await page.goto('/workout/session')
  await expect(page.getByRole('heading', { name: '我的卧推', exact: true })).toBeVisible()
})
