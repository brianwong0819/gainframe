import { readFile } from 'node:fs/promises'

import { expect, test } from '@playwright/test'

import { put, signInAs, uuidv7 } from './seed.ts'

test.use({ locale: 'zh-CN' })

// ROADMAP M7-20: the records and the personal details are found from Settings
// by their plain names.
test('Settings leads to the export and to the birth year', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'canShare', { value: undefined })
  })
  await page.goto('/')
  await page.getByRole('link', { name: '设置' }).click()
  await page.getByRole('link', { name: /^数据和备份/ }).click()
  await expect(page).toHaveURL(/\/settings\/data\/?$/)
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出全部数据（JSON）' }).click()
  await download
  await page.locator('[data-back-link]').click()
  await expect(page).toHaveURL(/\/settings\/?$/)

  const profile = page.getByRole('button', { name: /^每日目标/ })
  const sheet = page.getByRole('dialog', { name: '每日目标' })
  const details = sheet.getByRole('button', { name: /^帮我算/ })
  await profile.click()
  await details.click()
  // Without targets there is nothing to keep, so only the estimate is offered.
  await expect(sheet.getByRole('button', { name: '用这个目标' })).toBeVisible()
  await expect(sheet.getByRole('button', { name: '只存资料，目标不变' })).toHaveCount(0)
  await sheet.getByRole('button', { name: '用这个目标' }).click()

  // A target set by hand survives a corrected birth year.
  const protein = sheet.getByRole('textbox', { name: '蛋白质目标（克）' })
  await protein.fill('151')
  await protein.press('Enter')
  await expect(protein).toHaveValue('151')
  await details.click()
  const birthYear = sheet.getByRole('textbox', { name: '出生年份' })
  await birthYear.fill('1998')
  await birthYear.press('Enter')
  await expect(birthYear).toHaveValue('1998')
  await sheet.getByRole('button', { name: '只存资料，目标不变' }).click()
  await expect(details).toContainText('1998 年生')
  await expect(protein).toHaveValue('151')

  await page.reload()
  await profile.click()
  await expect(details).toContainText('1998 年生')
  await expect(protein).toHaveValue('151')
})

// ROADMAP M1-11: "Export all data (JSON)" as a backup. On the iPhone the file
// goes to the share sheet; elsewhere it downloads.
test('exports all data through the share sheet', async ({ page }) => {
  await page.addInitScript(() => {
    const shared: string[] = []
    Object.defineProperty(window, '__shared', { value: shared })
    Object.defineProperty(navigator, 'canShare', { value: () => true })
    Object.defineProperty(navigator, 'share', {
      value: async ({ files }: { files: File[] }) => {
        for (const file of files) shared.push(`${file.name}\n${await file.text()}`)
      },
    })
  })
  await page.goto('/workout')
  await page.getByRole('button', { name: '开始训练' }).click()
  await expect(page).toHaveURL(/\/workout\/session\/?$/)

  await page.goto('/settings/data')
  await expect(page.getByTestId('export-counts')).toHaveText('1 次训练 · 0 个计划 · 0 个自定义动作')
  await page.getByRole('button', { name: '导出全部数据（JSON）' }).click()
  await expect
    .poll(() => page.evaluate(() => Number(Reflect.get(Reflect.get(window, '__shared'), 'length'))))
    .toBe(1)
  const shared = await page.evaluate(() => String(Reflect.get(Reflect.get(window, '__shared'), 0)))
  const [name = '', ...lines] = shared.split('\n')
  expect(name).toMatch(/^gainframe-\d{4}-\d{2}-\d{2}\.json$/)
  const data: unknown = JSON.parse(lines.join('\n'))
  expect(data).toMatchObject({
    format: 'gainframe-export',
    formatVersion: 1,
    release: 'local',
    tables: { workouts: [{ endedAt: null }], plans: [], exercises: [] },
  })
})

test('downloads the export where there is no share sheet', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'canShare', { value: undefined })
  })
  await page.goto('/settings/data')
  await expect(page.getByTestId('export-counts')).toHaveText('0 次训练 · 0 个计划 · 0 个自定义动作')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出全部数据（JSON）' }).click()
  const file = await download
  expect(file.suggestedFilename()).toMatch(/^gainframe-\d{4}-\d{2}-\d{2}\.json$/)
  const path = await file.path()
  const data: unknown = JSON.parse(await readFile(path, 'utf8'))
  expect(data).toMatchObject({ format: 'gainframe-export', tables: { workouts: [] } })
})

// "Clear all data" resets the device without reinstalling the Home Screen app:
// two taps, then the app reopens at Today with empty tables.
test('clears all data after a second tap and reopens at Today', async ({ page }) => {
  await page.goto('/workout')
  await page.getByRole('button', { name: '开始训练' }).click()
  await expect(page).toHaveURL(/\/workout\/session\/?$/)

  await page.goto('/settings/data')
  await expect(page.getByTestId('export-counts')).toHaveText('1 次训练 · 0 个计划 · 0 个自定义动作')
  await page.getByRole('button', { name: '清空全部数据' }).click()
  await expect(page).toHaveURL(/\/settings\/data\/?$/)
  await page.getByRole('button', { name: '再点一次确认清空' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('heading', { name: '今天' })).toBeVisible()

  await page.goto('/settings/data')
  await expect(page.getByTestId('export-counts')).toHaveText('0 次训练 · 0 个计划 · 0 个自定义动作')
})

// "Import from a file" reads an export back, for moving the records to another
// environment or phone. The sheet summarises the file before anything changes.
test('imports an exported file after showing what it holds', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'canShare', { value: undefined })
  })
  await page.goto('/workout')
  await page.getByRole('button', { name: '开始训练' }).click()
  await expect(page).toHaveURL(/\/workout\/session\/?$/)

  await page.goto('/settings/data')
  await expect(page.getByTestId('export-counts')).toHaveText('1 次训练 · 0 个计划 · 0 个自定义动作')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出全部数据（JSON）' }).click()
  const exported = await (await download).path()
  await page.getByRole('button', { name: '清空全部数据' }).click()
  await page.getByRole('button', { name: '再点一次确认清空' }).click()
  await expect(page).toHaveURL(/\/$/)

  await page.goto('/settings/data')
  await expect(page.getByTestId('export-counts')).toHaveText('0 次训练 · 0 个计划 · 0 个自定义动作')
  await page.getByTestId('import-file').setInputFiles(exported)
  const sheet = page.getByRole('dialog', { name: '从文件导入' })
  await expect(sheet.getByTestId('import-counts')).toHaveText(
    '1 次训练 · 0 个计划 · 0 个自定义动作 · 0 餐 · 0 次体重',
  )
  await sheet.getByRole('button', { name: /^导入 \d+ 条记录$/ }).click()
  await expect(sheet.getByTestId('import-result')).toHaveText(/^已导入 \d+ 条记录$/)
  await expect(sheet.getByText('目前只在这台手机上。登录后就能备份。')).toBeVisible()
  await sheet.getByRole('button', { name: '关闭' }).last().click()
  await expect(sheet).toBeHidden()
  await expect(page.getByTestId('export-counts')).toHaveText('1 次训练 · 0 个计划 · 0 个自定义动作')

  await page.getByTestId('import-file').setInputFiles(exported)
  await expect(sheet.getByText('文件里的记录这台手机上都已经有了。')).toBeVisible()
})

// ROADMAP M2-14: one record the app cannot read does not cost the others.
test('imports the readable records of a file and names the ones left out', async ({ page }) => {
  await page.goto('/workout')
  await page.getByRole('button', { name: '开始训练' }).click()
  await expect(page).toHaveURL(/\/workout\/session\/?$/)
  await page.goto('/settings/data')
  await expect(page.getByTestId('export-counts')).toHaveText('1 次训练 · 0 个计划 · 0 个自定义动作')

  const at = Date.parse('2026-11-01T00:00:00Z')
  const instant = new Date(at).toISOString()
  const plan = (n: number, name: unknown) => ({
    id: uuidv7(at + n),
    userId: null,
    createdAt: instant,
    updatedAt: instant,
    deletedAt: null,
    name,
    activatedAt: null,
  })
  const planDay = (n: number, planId: string) => ({ ...plan(n, '推'), planId, position: 0 })
  const bad = plan(1, 7)
  const good = plan(2, '我的计划')
  const tables = Object.fromEntries(
    [
      ...['exercises', 'planItems', 'workouts', 'workoutExercises', 'workoutSets'],
      ...['meals', 'mealItems', 'profiles', 'bodyMetrics', 'foods', 'exerciseUnits'],
    ].map((name): [string, unknown[]] => [name, []]),
  )
  const file = {
    name: 'gainframe-2026-11-01.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        format: 'gainframe-export',
        formatVersion: 1,
        databaseVersion: 34,
        exportedAt: instant,
        tables: {
          ...tables,
          plans: [bad, good],
          planDays: [planDay(3, bad.id), planDay(4, good.id)],
        },
      }),
    ),
  }
  await page.getByTestId('import-file').setInputFiles(file)
  const sheet = page.getByRole('dialog', { name: '从文件导入' })
  const leftOut = sheet.getByTestId('import-left-out')
  await expect(leftOut).toContainText('2 条记录无法导入')
  await expect(leftOut).toContainText('1 个计划 · 计划里的 1 项内容')
  await sheet.getByRole('button', { name: '导入 2 条记录' }).click()
  await expect(sheet.getByTestId('import-result')).toHaveText('已导入 2 条记录')
  await expect(leftOut).toContainText('2 条记录无法导入')
  await sheet.getByRole('button', { name: '关闭' }).last().click()
  await expect(sheet).toBeHidden()
  await expect(page.getByTestId('export-counts')).toHaveText('1 次训练 · 1 个计划 · 0 个自定义动作')

  await page.getByTestId('import-file').setInputFiles(file)
  await expect(sheet.getByText('其余的记录这台手机上都已经有了。')).toBeVisible()
  await expect(leftOut).toBeVisible()
})

test('refuses a file that is not an export and writes nothing', async ({ page }) => {
  await page.goto('/settings/data')
  await page.getByTestId('import-file').setInputFiles({
    name: 'notes.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"hello":"world"}'),
  })
  const sheet = page.getByRole('dialog', { name: '从文件导入' })
  await expect(sheet.getByText('这不是积肌导出的文件。', { exact: false })).toBeVisible()
  await expect(sheet.getByRole('button', { name: '选择其他文件' })).toBeVisible()
  await sheet.getByRole('button', { name: '关闭' }).click()
  await expect(sheet).toBeHidden()
})

// ROADMAP M2-12: the page says only what is known about the backup.
const words = {
  'zh-CN': {
    loadSample: '看示例数据',
    never: ['这台手机还没有完成过备份。', '还没备份过'],
    waiting: ['还有 1 条改动没备份。', '还有 1 条改动没备份'],
    refused: ['还有 1 条改动没备份。', '账号没有收下它们，所以只存在这台手机上'],
    backedUp: ['记录已备份在账号里。', '它们都已备份在账号里'],
    sample: ['现在是示例数据，不会备份。', '删除这台设备上的示例数据'],
    backUp: '先备份',
    claim: '已备份在账号里',
  },
  'en-US': {
    loadSample: 'Load sample data',
    never: ['This phone has not finished a backup yet.', 'Not backed up yet'],
    waiting: ['1 change is not backed up yet.', '1 change is not backed up'],
    refused: ['1 change is not backed up yet.', 'Your account did not accept them'],
    backedUp: ['Your records are backed up', 'They are all backed up in your account'],
    sample: ['This is sample data, which is not backed up.', 'Deletes the sample on this device'],
    backUp: 'Back up first',
    claim: 'backed up in your account',
  },
}

for (const [locale, text] of Object.entries(words)) {
  test.describe(locale, () => {
    test.use({ locale })

    test('words follow the state of the backup', async ({ page }) => {
      await page.goto('/settings/data')
      await signInAs(page, [])
      const hint = page.getByTestId('backup-hint')
      const backUp = page.getByRole('button', { name: text.backUp })
      const shows = async ([above, below]: string[]) => {
        await expect(hint).toContainText(above ?? '')
        await expect(page.getByText(below ?? '').first()).toBeVisible()
      }

      await shows(text.never)
      await expect(backUp).toBeVisible()

      await put(page, {
        settings: [{ key: 'lastSyncAt', value: new Date().toISOString() }],
        outbox: [{ table: 'workouts', rowId: 'waiting' }],
      })
      await page.reload()
      await shows(text.waiting)
      await expect(backUp).toBeVisible()

      await page.evaluate(
        () =>
          new Promise<void>((resolve) => {
            const open = indexedDB.open('gainframe')
            open.onsuccess = () => {
              const transaction = open.result.transaction('outbox', 'readwrite')
              transaction.objectStore('outbox').clear()
              transaction.oncomplete = () => {
                open.result.close()
                resolve()
              }
            }
          }),
      )
      await page.reload()
      await shows(text.backedUp)
      await expect(backUp).toHaveCount(0)

      // A row the server refused (M2-13): backing up first would not help.
      const refusedAt = new Date().toISOString()
      await put(page, {
        refusedRows: [
          {
            table: 'workouts',
            rowId: 'refused',
            reason: 'invalid',
            release: 'local',
            refusedAt,
          },
        ],
      })
      await page.reload()
      await shows(text.refused)
      await expect(backUp).toHaveCount(0)
    })

    test('the sample never reads as backed up', async ({ page }) => {
      await page.goto('/')
      await page.getByRole('button', { name: text.loadSample }).click()
      await expect(page.getByTestId('demo-notice')).toBeVisible()

      await page.goto('/settings/data')
      await expect(page.getByTestId('backup-hint')).toContainText(text.sample[0] ?? '')
      // Also with a session on the device, which sign-in normally prevents here.
      await signInAs(page, [])
      await expect(page.getByTestId('backup-hint')).toContainText(text.sample[0] ?? '')
      await expect(page.getByText(text.sample[1] ?? '')).toBeVisible()
      await expect(page.getByText(text.claim)).toHaveCount(0)
    })
  })
}
