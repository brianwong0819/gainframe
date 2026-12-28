import { expect, type Page, test } from '@playwright/test'

import { keepSets } from './complete-set'
import { put, uuidv7 } from './seed'

// ROADMAP M1-14: a hold logs added load and a time, a cardio machine logs a
// time, distance and level. Times read as m:ss and are typed as digits that
// fill from the right; the cardio row still holds its check on a 320 px screen.
test.use({ locale: 'zh-CN' })

async function seedExercises(page: Page) {
  const at = Date.now() - 60_000
  const created = new Date(at).toISOString()
  const row = { userId: null, deletedAt: null, createdAt: created, updatedAt: created }
  const exercise = { secondaryMuscles: [], defaultRestS: 60, cues: null, nameEn: null }
  await put(page, {
    // A weigh-in, so a built-in cardio set gets an energy estimate.
    bodyMetrics: [
      {
        ...row,
        id: uuidv7(at - 1),
        measuredAt: created,
        localDate: new Date(at).toLocaleDateString('en-CA'),
        weightKg: 60,
        bodyFatPct: null,
        skeletalMuscleKg: null,
        fatMassKg: null,
        source: 'manual',
      },
    ],
    exercises: [
      {
        ...row,
        ...exercise,
        id: uuidv7(at),
        nameZh: '测试平板支撑',
        muscle: 'core',
        equipment: 'bodyweight',
        logType: 'duration',
      },
      {
        ...row,
        ...exercise,
        id: uuidv7(at + 1),
        nameZh: '测试爬楼机',
        muscle: 'quads',
        equipment: 'machine',
        logType: 'cardio',
      },
    ],
  })
}

async function addExercise(page: Page, name: string) {
  await page.getByRole('button', { name: '添加动作' }).click()
  await page.getByRole('searchbox').fill(name)
  await page
    .getByRole('dialog')
    .getByRole('button', { name: new RegExp(`^${name}`) })
    .click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await keepSets(page, 1)
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
  await seedExercises(page)
  // Dexie does not see rows written straight into IndexedDB until the page loads again.
  await page.goto('/workout')
  await page.getByRole('button', { name: '开始训练' }).click()
  await expect(page).toHaveURL(/\/workout\/session\/?$/)
})

test('a hold starts at 0:30, takes typed digits and steps by 5 s', async ({ page }) => {
  await addExercise(page, '测试平板支撑')
  const time = page.getByRole('textbox', { name: '第 1 组时间' })
  await expect(time).toHaveValue('0:30')
  await time.fill('130')
  await time.press('Enter')
  await expect(time).toHaveValue('1:30')
  await page.getByRole('button', { name: '第 1 组加时间' }).click()
  await expect(time).toHaveValue('1:35')
  await expect(page.getByRole('button', { name: '完成第 1 组' }).last()).toHaveText('完成 · 1:35')
})

test('a cardio set logs time, distance and level, and its row fits', async ({ page }) => {
  await addExercise(page, '测试爬楼机')
  await expect(page.getByRole('textbox', { name: '第 1 组时间' })).toHaveValue('20:00')
  const distance = page.getByRole('textbox', { name: '第 1 组距离' })
  await expect(distance).toHaveValue('')
  await distance.fill('2,1')
  await distance.press('Enter')
  await expect(distance).toHaveValue('2.1')
  const higher = page.getByRole('button', { name: '第 1 组加档位' })
  for (let tap = 0; tap < 8; tap += 1) await higher.click()
  await expect(page.getByRole('textbox', { name: '第 1 组档位' })).toHaveValue('8')
  await expect(page.getByRole('button', { name: '完成第 1 组' }).last()).toHaveText(
    '完成 · 20:00 · 2.1 km · 8 档',
  )

  // The check stays inside the exercise card at every device width.
  const card = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: '测试爬楼机' }) })
  const check = card.getByRole('button', { name: '完成第 1 组' })
  const cardBox = await card.boundingBox()
  const checkBox = await check.boundingBox()
  expect(cardBox).not.toBeNull()
  expect(checkBox).not.toBeNull()
  if (cardBox && checkBox) {
    expect(checkBox.x + checkBox.width).toBeLessThanOrEqual(cardBox.x + cardBox.width)
  }
})

test('a cardio set takes the machine figures in its details sheet', async ({ page }) => {
  await addExercise(page, '测试爬楼机')
  await page.getByRole('button', { name: '心率 · 热量' }).click()
  const sheet = page.getByRole('dialog')
  const heartRate = sheet.getByRole('textbox', { name: '第 1 组平均心率' })
  await expect(heartRate).toHaveValue('')
  await heartRate.fill('142')
  await heartRate.press('Enter')
  await expect(heartRate).toHaveValue('142')
  await sheet.getByRole('button', { name: '第 1 组加层数' }).click()
  await expect(sheet.getByRole('textbox', { name: '第 1 组层数' })).toHaveValue('1')
  await sheet.getByRole('button', { name: '第 1 组减层数' }).click()
  await expect(sheet.getByRole('textbox', { name: '第 1 组层数' })).toHaveValue('')
})

test('a hold timed by the app stores the time held and completes the set', async ({ page }) => {
  await addExercise(page, '测试平板支撑')
  await page.getByRole('button', { name: '第 1 组开始计时' }).click()
  const timer = page.locator('.set-panel').getByRole('timer')
  await expect(timer).toContainText('目标 0:30')
  await expect(timer).toContainText('0:02')
  await page.getByRole('button', { name: '第 1 组停止计时并完成' }).click()
  await expect(page.getByRole('button', { name: '取消完成第 1 组' })).toBeVisible()
  const held = page.getByRole('main').getByRole('button', { name: '组 1' })
  await expect(held).toContainText(/0:0[2-9]/)
  // A hold lifts no volume, so the finish prompt does not say "0 kg".
  await page.keyboard.press('Escape')
  const prompt = page.locator('.dock-panel')
  await expect(prompt).toContainText('1 组全部完成')
  await expect(prompt).not.toContainText('0 kg')
})

test('built-in holds and cardio: a longer hold is a record, and the summary reads both', async ({
  page,
}) => {
  const finish = async () => {
    await page.getByRole('button', { name: '结束训练' }).first().click()
    await page.getByRole('dialog').getByRole('button', { name: '结束', exact: true }).click()
    await expect(page).toHaveURL(/\/workout\/summary\/?#/)
  }
  const holdFor = async (digits: string, shown: string) => {
    const time = page.getByRole('textbox', { name: '第 1 组时间' })
    await time.fill(digits)
    await time.press('Enter')
    await expect(time).toHaveValue(shown)
    // The workout's last set starts no rest.
    await page.getByRole('main').getByRole('button', { name: '完成第 1 组' }).last().click()
    await expect(page.getByRole('button', { name: '取消完成第 1 组' })).toBeVisible()
  }

  await addExercise(page, '平板支撑')
  await holdFor('45', '0:45')
  await finish()

  await page.getByRole('link', { name: '完成', exact: true }).click()
  await page.getByRole('button', { name: '开始训练' }).click()
  await addExercise(page, '平板支撑')
  await holdFor('100', '1:00')
  await addExercise(page, '爬楼机')
  // A cardio set starts no rest, so no sheet follows it.
  await page.getByRole('main').getByRole('button', { name: '完成第 1 组' }).last().click()
  await finish()

  const hold = page.getByRole('listitem').filter({ hasText: '平板支撑' })
  await expect(hold).toContainText('新纪录')
  await expect(hold).toContainText('最佳 1:00')
  await expect(hold).toContainText('1 组 · 共 1:00 · 时长超过以往')
  // 20 minutes at 9.3 MET and 60 kg.
  await expect(page.getByRole('listitem').filter({ hasText: '爬楼机' })).toContainText(
    '20:00约 186 kcal',
  )
  // Neither adds volume, so the summary leaves it out.
  await expect(page.getByText('容量')).toBeHidden()
})
