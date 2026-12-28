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

// The hour is written as everywhere else in the app: the sample trains at 19:00.
test.describe('in English', () => {
  test.use({ locale: 'en-GB' })

  test('the usual start time is written with AM or PM', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Load sample data' }).click()
    await expect(page.getByTestId('demo-notice')).toBeVisible()
    await page.goto('/progress/known')
    await expect(page.getByRole('button', { name: /7:00\sPM/ })).toBeVisible()
  })
})

// M9-11: the verdict on the weight page is a fact here too.
test('the sample knows its gain is likely muscle', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '看示例数据' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
  await page.goto('/progress/known')
  await page.getByRole('button', { name: /^\d+月\d+日 到 \d+月\d+日，涨的多半是肌肉/ }).click()
  await expect(page.getByText(/^体重 \+[\d.]+ kg，腰 \+[\d.]+ cm，手臂 \+/)).toBeVisible()
  await expect(page.getByText(/^根据 \d+ 天的围度和体重/)).toBeVisible()
})

test('before any record every fact says what it still needs', async ({ page }) => {
  await page.goto('/progress/known')
  await expect(page.getByRole('heading', { name: '还在学' })).toBeVisible()
  await expect(page.getByText('0 / 8', { exact: true })).toBeVisible()
  await expect(page.getByText('再练 6 次', { exact: true })).toBeVisible()
  await expect(page.getByText('再完整记 14 天饮食', { exact: true })).toBeVisible()
})

// M9-05: a user who already knows a fact sets it before the log can tell; the
// target calculator then builds on it.
test('a maintenance energy still being learned can be set', async ({ page }) => {
  await page.goto('/progress/known')
  const row = page.getByRole('button', { name: /^维持热量/ })
  await row.click()
  await expect(row).toHaveAttribute('aria-expanded', 'true')
  const save = page.getByRole('button', { name: '保存' })
  await expect(save).toBeDisabled()
  await page.getByLabel('每天维持热量（kcal）').fill('2450')
  await save.click()

  const fact = page.getByRole('button', { name: /维持体重大约要每天 2,450 kcal/ })
  await expect(fact).toContainText('你改的')
  await fact.click()
  await expect(page.getByText('记录还不够，还算不出来', { exact: true })).toBeVisible()
})

test('training days still being learned are saved only once a day is picked', async ({ page }) => {
  await page.goto('/progress/known')
  await page.getByRole('button', { name: /^常练的日子/ }).click()
  const save = page.getByRole('button', { name: '保存' })
  await expect(save).toBeDisabled()
  await page.getByRole('group', { name: '训练日' }).getByRole('button').first().click()
  await save.click()
  await expect(page.getByRole('button', { name: /你通常星期一练/ })).toContainText('你改的')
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

// M9-04: a plan that rests less than the user really does is brought in line
// in one tap; the row then agrees with the plan, and undo brings the
// suggestion back.
test('the rest habit is written into the current plan in one tap and undone', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '看示例数据' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
  // The sample rests about two minutes between sets; plan one minute.
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('gainframe')
        open.onerror = () => {
          reject(new Error('IndexedDB did not open'))
        }
        open.onsuccess = () => {
          const transaction = open.result.transaction('planItems', 'readwrite')
          const cursor = transaction.objectStore('planItems').openCursor()
          cursor.onsuccess = () => {
            if (cursor.result === null) return
            cursor.result.update({ ...cursor.result.value, restS: 60 })
            cursor.result.continue()
          }
          transaction.oncomplete = () => {
            open.result.close()
            resolve()
          }
        }
      }),
  )
  await page.goto('/progress/known')

  const rest = page.getByRole('button', { name: /^组间实际休息约/ })
  await expect(rest).toContainText('计划是 1:00')
  await rest.click()
  const apply = page.getByRole('button', { name: '计划休息加 1:00' })
  await apply.click()

  await expect(rest).toContainText('计划是 2:00')
  await expect(apply).toHaveCount(0)
  await expect(page.getByText('计划休息已加 1:00', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: '撤销' }).click()
  await expect(rest).toContainText('计划是 1:00')
  await expect(apply).toBeVisible()
})
