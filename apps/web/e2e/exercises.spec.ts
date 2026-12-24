import { expect, test } from '@playwright/test'

import { signInAs } from './seed.ts'

// The library shows the user's best set of an exercise and can be narrowed to
// the exercises they have done. The test runs in Chinese, the language the
// static export renders.
test.use({ locale: 'zh-CN' })

test('a done exercise shows its best set and passes the "done" filter', async ({ page }) => {
  await page.goto('/workout/exercises')
  const list = page.getByRole('list', { name: '动作' })
  await expect(list.getByRole('listitem').first()).toBeVisible()
  // Nothing has been done yet, so the filter is not offered.
  await expect(page.getByRole('button', { name: '练过' })).toHaveCount(0)

  await page.goto('/workout')
  await page.getByRole('button', { name: '开始训练' }).click()
  await page.getByRole('button', { name: '添加动作' }).click()
  await page.getByRole('searchbox').fill('杠铃卧推')
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^杠铃卧推/ })
    .click()
  await expect(page.getByRole('dialog')).toBeHidden()
  const weight = page.getByRole('textbox', { name: '第 1 组重量' })
  await weight.fill('80')
  await weight.press('Enter')
  await expect(weight).toHaveValue('80')
  const reps = page.getByRole('textbox', { name: '第 1 组次数' })
  await reps.fill('5')
  await reps.press('Enter')
  await expect(reps).toHaveValue('5')
  await page.getByRole('main').getByRole('button', { name: '完成第 1 组' }).last().click()
  await expect(page.getByRole('button', { name: '取消完成第 1 组' })).toBeVisible()

  await page.goto('/workout/exercises')
  await expect(list.getByRole('listitem').filter({ hasText: '杠铃卧推' }).first()).toContainText(
    '最好 80 kg × 5',
  )
  await page.getByRole('button', { name: '练过' }).click()
  await expect(list.getByRole('listitem')).toHaveCount(1)
  // With a muscle group nothing was done for, the list says so.
  await page.getByRole('button', { name: '背', exact: true }).click()
  await expect(page.getByText('这个筛选下还没有练过的动作。')).toBeVisible()
})

// M1-26: adding an exercise starts from the user's own, not from the library's
// first chest press.
test('the picker lists the exercises already trained first, narrowed by muscle', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: '看示例数据' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
  await page.goto('/workout')
  await page.getByRole('button', { name: '空白训练' }).click()
  await expect(page).toHaveURL(/\/workout\/session\/?$/)

  const picker = page.getByRole('dialog', { name: '添加动作' })
  const yours = picker.getByRole('list', { name: '你练过的' }).getByRole('listitem')
  const others = picker.getByRole('list', { name: '其他动作' }).getByRole('listitem')
  await page.getByRole('button', { name: '添加动作' }).click()
  await expect(others.first()).toBeVisible()
  const trained = await yours.count()
  expect(trained).toBeGreaterThan(3)

  await picker.getByRole('button', { name: '背', exact: true }).click()
  await expect(others.filter({ hasNotText: '背' })).toHaveCount(0)
  await expect(yours.filter({ hasNotText: '背' })).toHaveCount(0)
  const name = await yours.first().locator('span').first().innerText()
  await yours.first().getByRole('button').click()
  await expect(picker).toBeHidden()
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()

  // Now in the workout, it has moved to its place in the library.
  await page.getByRole('button', { name: '添加动作' }).click()
  await expect(yours).toHaveCount(trained - 1)
  await expect(yours.filter({ hasText: name })).toHaveCount(0)
  await expect(others.filter({ hasText: name }).first()).toBeVisible()
  await picker.getByRole('searchbox').fill('杠铃卧推')
  await expect(yours).toHaveCount(0)
  await expect(
    picker.getByRole('list', { name: '动作' }).getByRole('listitem').first(),
  ).toContainText('杠铃卧推')
})

test('a plan day adds from the same list, without the exercises it already has', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: '看示例数据' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
  await page.goto('/workout/plans')
  await page.getByRole('link', { name: /天循环/ }).click()
  await page.getByRole('button', { name: '添加动作' }).first().click()
  const dialog = page.getByRole('dialog')
  const yours = dialog.getByRole('list', { name: '你练过的' }).getByRole('listitem')
  await expect(yours.filter({ hasText: '高位下拉' })).toHaveCount(1)
  // Day A holds the squat.
  await expect(yours.filter({ hasText: '杠铃深蹲' })).toHaveCount(0)
})

test('before any training the picker is the plain library', async ({ page }) => {
  await page.goto('/workout')
  await page.getByRole('button', { name: '开始训练' }).click()
  await page.getByRole('button', { name: '添加动作' }).click()
  const picker = page.getByRole('dialog', { name: '添加动作' })
  await expect(picker.getByRole('list', { name: '动作' })).toBeVisible()
  await expect(picker.getByText('你练过的')).toHaveCount(0)
  await expect(picker.getByText('其他动作')).toHaveCount(0)
})

// M1-16: a search that finds nothing offers the AI lookup to members of the AI
// group only. This build has no API, so the lookup ends with the sign-in line;
// the answers are covered by the endpoint's tests and `lookupDraft`.
test('a name the library lacks can be looked up by an AI member, and created by anyone', async ({
  page,
}) => {
  await page.goto('/')
  await signInAs(page, [])
  // The list appears once the page has read the database, so the search
  // below reaches React rather than the prerendered input.
  const list = page.getByRole('list', { name: '动作' })
  await page.goto('/workout/exercises')
  await expect(list.getByRole('listitem').first()).toBeVisible()
  const search = page.getByRole('searchbox', { name: '搜索' })
  await search.fill('double track row pull back')
  await expect(page.getByText('没有找到“double track row pull back”。')).toBeVisible()
  await expect(page.getByRole('button', { name: '新建“double track row pull back”' })).toBeVisible()
  await expect(page.getByRole('button', { name: /让 AI 查一下/ })).toHaveCount(0)

  await page.goto('/')
  await signInAs(page, ['ai'])
  await page.goto('/workout/exercises')
  await expect(list.getByRole('listitem').first()).toBeVisible()
  await search.fill('double track row pull back')
  await page.getByRole('button', { name: /让 AI 查一下/ }).click()
  await expect(page.getByText('登录后才能用 AI 查询。')).toBeVisible()

  await page.getByRole('button', { name: '新建“double track row pull back”' }).click()
  await expect(page.getByRole('textbox', { name: '英文名称' })).toHaveValue(
    'double track row pull back',
  )
  await expect(page.getByRole('textbox', { name: '动作要点（中文）' })).toHaveValue('')
})

test('a new exercise can be logged as cardio, which shows no rest', async ({ page }) => {
  const list = page.getByRole('list', { name: '动作' })
  await page.goto('/workout/exercises')
  await expect(list.getByRole('listitem').first()).toBeVisible()
  await page.getByRole('searchbox', { name: '搜索' }).fill('测试登山机')
  await page.getByRole('button', { name: '新建“测试登山机”' }).click()
  const form = page.getByRole('dialog')
  await expect(form.getByText('默认休息')).toBeVisible()
  await form.getByRole('button', { name: '有氧', exact: true }).click()
  // Cardio starts no rest timer, and a new one takes the whole body on a machine.
  await expect(form.getByText('默认休息')).toBeHidden()
  await expect(form.getByRole('button', { name: '全身' })).toHaveAttribute('aria-pressed', 'true')
  await form.getByRole('button', { name: '保存' }).click()
  await expect(list.getByRole('listitem').filter({ hasText: '测试登山机' })).toContainText(
    '全身 · 器械 · 有氧',
  )
})
