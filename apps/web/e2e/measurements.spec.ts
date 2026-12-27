import { expect, type Page, test } from '@playwright/test'

import { DAY_MS, earlierToday, put, uuidv7 } from './seed'

// ROADMAP M4-18: body circumferences on the weight page.
test.use({ locale: 'zh-CN' })

const cardOf = (page: Page) =>
  page.locator('section').filter({ has: page.getByRole('heading', { name: '围度' }) })

// The left arm and the waist measured four and two weeks ago.
async function seedMeasurements(page: Page) {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
  const rows = [
    { daysAgo: 28, site: 'leftArm', valueCm: 33.5 },
    { daysAgo: 28, site: 'waist', valueCm: 74 },
    { daysAgo: 14, site: 'leftArm', valueCm: 34 },
    { daysAgo: 14, site: 'waist', valueCm: 74 },
  ].map(({ daysAgo, site, valueCm }) => {
    const at = new Date(earlierToday() - daysAgo * DAY_MS)
    const instant = at.toISOString()
    return {
      id: uuidv7(at.getTime()),
      userId: null,
      createdAt: instant,
      updatedAt: instant,
      deletedAt: null,
      measuredAt: instant,
      localDate: at.toLocaleDateString('en-CA'),
      site,
      valueCm,
    }
  })
  await put(page, { bodyMeasurements: rows })
  await page.goto('/progress/weight')
}

test('a first measurement saves only the sites filled in', async ({ page }) => {
  await page.goto('/progress/weight')
  const card = cardOf(page)
  await expect(card).toContainText('用软尺量')
  await card.getByRole('button', { name: '记围度' }).click()
  const sheet = page.getByRole('dialog', { name: '记围度' })

  await sheet.getByRole('button', { name: '记下' }).click()
  await expect(sheet.getByRole('status')).toHaveText('先填一个部位再记。')

  const arm = sheet.getByLabel('左臂（厘米）')
  await arm.fill('34,2')
  await arm.press('Enter')
  await expect(arm).toHaveValue('34.2')
  await expect(sheet.getByLabel('左大腿（厘米）')).toHaveCount(0)
  await sheet.getByRole('button', { name: '量其他部位' }).click()
  const thigh = sheet.getByLabel('左大腿（厘米）')
  await thigh.fill('51')
  await thigh.press('Enter')
  await expect(thigh).toHaveValue('51.0')
  await sheet.getByRole('button', { name: '记下 2 个部位' }).click()
  await expect(sheet).toBeHidden()

  await expect(card.getByRole('listitem')).toHaveCount(2)
  await expect(card.getByRole('button', { name: /^左臂/ })).toContainText('34.2 cm')
  await expect(card.getByRole('button', { name: /^左大腿/ })).toContainText('第一次量')
})

test('the next time starts from the last values and shows the change', async ({ page }) => {
  await seedMeasurements(page)
  const card = cardOf(page)
  await card.getByRole('button', { name: '记围度' }).click()
  const sheet = page.getByRole('dialog', { name: '记围度' })
  // Only what was measured last time is offered.
  await expect(sheet.getByRole('listitem')).toHaveCount(2)

  const armUp = sheet.getByRole('button', { name: '左臂加' })
  await armUp.click()
  await expect(sheet.getByRole('listitem').first()).toContainText('和上次一样')
  await armUp.click()
  await expect(sheet.getByRole('listitem').first()).toContainText('比上次 +0.5 cm')

  // Closing by accident keeps the figure.
  await sheet.getByRole('button', { name: '关闭' }).click()
  await expect(sheet).toBeHidden()
  await card.getByRole('button', { name: '记围度' }).click()
  await expect(sheet.getByLabel('左臂（厘米）')).toHaveValue('34.5')
  await sheet.getByRole('button', { name: '记下 1 个部位' }).click()
  await expect(sheet).toBeHidden()
  await expect(card.getByRole('button', { name: /^左臂/ })).toContainText('+0.5')

  // A second measurement on the same day corrects the first.
  await card.getByRole('button', { name: '记围度' }).click()
  const arm = sheet.getByLabel('左臂（厘米）')
  await arm.fill('34.8')
  await arm.press('Enter')
  await expect(arm).toHaveValue('34.8')
  await sheet.getByRole('button', { name: '记下 1 个部位' }).click()
  await expect(sheet).toBeHidden()
  await expect(card.getByRole('button', { name: /^左臂/ })).toContainText('+0.8')
})

test('a site opens its chart, and a wrong measurement can be deleted', async ({ page }) => {
  await seedMeasurements(page)
  const card = cardOf(page)
  await card.getByRole('button', { name: /^左臂/ }).click()
  const sheet = page.getByRole('dialog', { name: '左臂' })
  await expect(sheet.getByRole('img', { name: '2 次测量的变化' })).toBeVisible()
  await expect(sheet.getByRole('listitem')).toHaveCount(2)

  await sheet.getByRole('listitem').first().getByRole('button').click()
  await sheet.getByRole('button', { name: '删除这次' }).click()
  await sheet.getByRole('button', { name: '再点一次删除' }).click()
  await expect(sheet.getByRole('listitem')).toHaveCount(1)
  await expect(sheet).toContainText('再量一次，就能画出变化。')

  // Deleting the last one closes the sheet and takes the site off the card.
  await sheet.getByRole('listitem').first().getByRole('button').click()
  await sheet.getByRole('button', { name: '删除这次' }).click()
  await sheet.getByRole('button', { name: '再点一次删除' }).click()
  await expect(sheet).toBeHidden()
  await expect(card.getByRole('listitem')).toHaveCount(1)
})

// M9-11: the card above the measurements says what the verdict still needs,
// and gives it once the weigh-ins around both measuring days are there.
test('the gain verdict asks for weigh-ins, then compares the arm with the waist', async ({
  page,
}) => {
  await seedMeasurements(page)
  const card = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: '涨的是不是肌肉' }) })
  await expect(card).toContainText('腰和手臂（或胸）同一天量')

  const instantOf = (daysAgo: number) => new Date(earlierToday() - daysAgo * DAY_MS)
  const row = (at: Date) => ({
    id: uuidv7(at.getTime()),
    userId: null,
    createdAt: at.toISOString(),
    updatedAt: at.toISOString(),
    deletedAt: null,
    measuredAt: at.toISOString(),
    localDate: at.toLocaleDateString('en-CA'),
  })
  await put(page, {
    bodyMetrics: [
      { daysAgo: 29, weightKg: 60 },
      { daysAgo: 28, weightKg: 60 },
      { daysAgo: 1, weightKg: 62 },
      { daysAgo: 0, weightKg: 62 },
    ].map(({ daysAgo, weightKg }) => ({
      ...row(instantOf(daysAgo)),
      weightKg,
      bodyFatPct: null,
      skeletalMuscleKg: null,
      fatMassKg: null,
      source: 'manual',
    })),
    bodyMeasurements: [
      { ...row(instantOf(0)), site: 'leftArm', valueCm: 34.5 },
      { ...row(instantOf(0)), site: 'waist', valueCm: 74.5 },
    ],
  })
  await page.reload()
  await expect(card).toContainText('多半是肌肉')
  await expect(card).toContainText('体重+2.0kg')
  await expect(card).toContainText('手臂+1.0cm')
  await expect(card).toContainText('腰+0.5cm')
  await expect(card).toContainText('软尺量的不是体脂')
})

test("the sample's four changes fit the gain card", async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '看示例数据' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
  await page.goto('/progress/weight')
  const card = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: '涨的是不是肌肉' }) })
  await expect(card.getByRole('term')).toHaveText(['体重', '手臂', '胸', '腰'])
  expect(await card.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0)
})

// M7-18: on Progress the verdict leads and the sites open in place.
test('Progress folds the measurements behind the verdict until asked for', async ({ page }) => {
  await seedMeasurements(page)
  await page.goto('/progress')
  const card = cardOf(page)
  await expect(card.getByRole('heading', { name: '涨的是不是肌肉' })).toBeVisible()
  await expect(card.getByRole('listitem')).toHaveCount(0)
  await card.getByRole('button', { name: '围度 · 2 个部位' }).click()
  await expect(card.getByRole('listitem')).toHaveCount(2)
})

// The way in must not wait for the seven weigh-ins of the average (L-099).
test('an empty app leads to the measurements and the weight page by taps', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: /^进度/ }).click()
  await expect(page).toHaveURL(/\/progress$/)
  const card = cardOf(page)
  await card.getByRole('button', { name: '记围度' }).click()
  const sheet = page.getByRole('dialog', { name: '记围度' })
  await sheet.getByRole('button', { name: '左臂加' }).click()
  await sheet.getByRole('button', { name: '记下 1 个部位' }).click()
  await expect(sheet).toBeHidden()
  await expect(card.getByRole('button', { name: /^左臂/ })).toContainText('30.0 cm')

  await page.getByRole('link', { name: '体重', exact: true }).click()
  await expect(page).toHaveURL(/\/progress\/weight$/)
  await expect(card.getByRole('button', { name: /^左臂/ })).toContainText('30.0 cm')
})
