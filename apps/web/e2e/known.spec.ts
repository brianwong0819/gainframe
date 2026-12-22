import { expect, test } from '@playwright/test'

// M9-01 "What it knows about you": the row at the end of "Since day one"
// opens the page; with the sample data the meter counts the known facts, a
// tap on one shows what it is based on, and before any record every fact is
// still being learned with what it needs.
test.use({ locale: 'zh-CN' })

test('the sample opens from Since day one with its facts and their basis', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '看示例数据' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
  await page.goto('/progress/journey')
  await page.getByRole('link', { name: /^它对你的了解/ }).click()
  await expect(page).toHaveURL(/\/progress\/known$/)

  await expect(page.getByRole('heading', { name: '它对你的了解', level: 1 })).toBeVisible()
  await expect(page.getByRole('meter', { name: '已经了解' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '训练' })).toBeVisible()
  const start = page.getByRole('button', { name: /开练/ })
  await start.click()
  await expect(start).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByText(/^根据 \d+ 次训练/)).toBeVisible()
})

test('before any record every fact says what it still needs', async ({ page }) => {
  await page.goto('/progress/known')
  await expect(page.getByRole('heading', { name: '还在学' })).toBeVisible()
  await expect(page.getByText('0 / 7', { exact: true })).toBeVisible()
  await expect(page.getByText('再练 6 次', { exact: true })).toBeVisible()
  await expect(page.getByText('再记 14 天饮食', { exact: true })).toBeVisible()
})

// M9-02: a known fact can be corrected; the page shows the user's value with
// "你改的" and what the log says, and "用回推算的" hands it back to the rules.
test('a corrected start time replaces the learned one until it is handed back', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: '看示例数据' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
  await page.goto('/progress/known')

  const start = page.getByRole('button', { name: /开练/ })
  const learned = (await start.innerText()).split('\n')[0] ?? ''
  await start.click()
  await page.getByRole('button', { name: '不对，我来改' }).click()
  await page.getByLabel('开练时间').fill('06:30')
  await page.getByRole('button', { name: '保存' }).click()

  await expect(page.getByRole('button', { name: /通常 06:30 左右开练/ })).toBeVisible()
  await expect(page.getByText('你改的', { exact: true })).toBeVisible()
  await expect(page.getByText(`按记录算的是：${learned}`, { exact: true })).toBeVisible()

  await page.getByRole('button', { name: '用回推算的' }).click()
  await expect(page.getByText('你改的', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /开练/ })).toContainText(learned)
})

// M9-04: the daily target calculator starts the energy target from the
// maintenance energy the page shows, and the formula stays one tap away.
test('the target calculator builds the energy target on the learned maintenance', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: '看示例数据' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
  await page.goto('/food')
  await page.getByRole('button', { name: '修改每日目标' }).click()
  const sheet = page.getByRole('dialog', { name: '每日目标' })
  await sheet.getByRole('button', { name: /^帮我算/ }).click()

  await expect(sheet.getByRole('button', { name: '按你的记录' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(sheet.getByText(/^按你 \d+ 天的饮食和体重算，维持约 [\d,]+ kcal$/)).toBeVisible()
  await expect(sheet.getByText(/^热量 = 维持热量 [\d,]+ \+300 kcal$/)).toBeVisible()

  await sheet.getByRole('button', { name: '按公式' }).click()
  await expect(sheet.getByText(/^热量 = 基础代谢 [\d,]+ × 活动系数/)).toBeVisible()
})
