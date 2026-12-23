import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type Page, test } from '@playwright/test'

import { delayScripts } from './loaded.ts'

// ROADMAP M7-17: the prerendered page shows its buttons before React attaches
// their handlers, and a tap in that window is lost (L-028, L-043, L-100).
test.use({ locale: 'zh-CN' })

test('no built page has a button that is enabled before the app has started', () => {
  const root = join(import.meta.dirname, '..', 'out')
  const files = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((file) =>
    file.endsWith('.html'),
  )
  const buttons = files.flatMap((file) =>
    [...readFileSync(join(root, file), 'utf8').matchAll(/<button\b[^>]*>/g)].map(
      ([tag]) => `${file}: ${tag}`,
    ),
  )
  // The build has prerendered buttons at all; without any the check says nothing.
  expect(buttons.length).toBeGreaterThan(0)
  expect(buttons.filter((button) => !button.includes(' disabled=""'))).toEqual([])
})

// The first button of each page that prerenders one, and what a tap on it shows.
const firstTaps: { path: string; button: string | RegExp; shows: (page: Page) => Promise<void> }[] =
  [
    {
      path: '/food/describe',
      button: '晚餐',
      shows: (page) => pressed(page, '晚餐'),
    },
    {
      path: '/settings',
      button: 'English',
      shows: (page) => expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible(),
    },
    {
      path: '/settings/weight-steps',
      button: 'lb',
      shows: (page) => pressed(page, 'lb'),
    },
    {
      path: '/workout/exercises',
      button: '新建',
      shows: (page) => expect(page.getByRole('dialog')).toBeVisible(),
    },
    {
      path: '/workout/templates',
      button: /^上下肢四分化/,
      shows: (page) => expect(page.getByRole('dialog').getByText('适合谁')).toBeVisible(),
    },
  ]

const pressed = (page: Page, name: string) =>
  expect(page.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true')

for (const { path, button, shows } of firstTaps) {
  test(`a button on ${path} works even when tapped as soon as it shows`, async ({ page }) => {
    // At breakfast time, so the meal type tapped below is not the one already picked.
    await page.clock.setFixedTime(new Date(2026, 11, 3, 8))
    await delayScripts(page)
    await page.goto(path, { waitUntil: 'commit' })
    await page.getByRole('button', { name: button, exact: true }).click()
    await shows(page)
  })
}

// The pages are built at some hour, and the prerendered choice is that hour's
// unless the page corrects it (L-102). Three hours, so two always differ from the build's.
for (const path of ['/food/describe', '/food/add']) {
  for (const [hour, meal] of [
    [8, '早餐'],
    [12, '午餐'],
    [18, '晚餐'],
  ] as const) {
    test(`${path} opened by its address at ${String(hour)}:00 picks ${meal}`, async ({ page }) => {
      await page.clock.setFixedTime(new Date(2026, 11, 3, hour))
      await page.goto(path)
      const picked = page.getByRole('group', { name: '餐别' }).locator('[aria-pressed="true"]')
      await expect(picked).toHaveText([meal])
    })
  }
}

test('text typed before the app has started stays in every prerendered field', async ({ page }) => {
  const root = join(import.meta.dirname, '..', 'out')
  const fields = readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.html'))
    .flatMap((file) =>
      [...readFileSync(join(root, file), 'utf8').matchAll(/<(?:input|textarea)\b[^>]*>/g)]
        .map(([tag]) => tag)
        .filter((tag) => !tag.includes(' disabled=""') && !tag.includes(' type="file"'))
        .map(() => `/${file.replaceAll('\\', '/').replace(/\.html$/, '')}`),
    )
  // The build has such fields at all; without any the check says nothing.
  expect(fields.length).toBeGreaterThan(0)
  for (const path of new Set(fields)) {
    // The scripts wait until the text is typed, however slow the device is.
    const typed = Promise.withResolvers<undefined>()
    const chunks = /\/_next\/static\/chunks\/.+\.js$/
    await page.route(chunks, async (route) => {
      await typed.promise
      await route.continue()
    })
    await page.goto(path, { waitUntil: 'commit' })
    const field = page.locator('input:not([type="file"]), textarea').first()
    await field.fill('abc')
    typed.resolve(undefined)
    await expect(page.locator('[data-hydrating]')).toHaveCount(0)
    await expect(field, path).toHaveValue('abc')
    // The page's own state has the text too, so typing goes on from it.
    await field.press('End')
    await field.pressSequentially('d')
    await expect(field, path).toHaveValue('abcd')
    await page.unroute(chunks)
  }
})

test('"从文件导入" asks for a file even when tapped as soon as it shows', async ({ page }) => {
  await delayScripts(page)
  await page.goto('/settings/diagnostics', { waitUntil: 'commit' })
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: '从文件导入' }).click()
  await chooser
})

test('a button waiting for the app to start looks the same as once it works', async ({ page }) => {
  await delayScripts(page)
  await page.goto('/food', { waitUntil: 'commit' })
  const previous = page.getByRole('button', { name: '前一天' })
  const colour = () => previous.evaluate((element) => getComputedStyle(element).color)
  await expect(previous).toBeDisabled()
  const waiting = await colour()
  await expect(previous).toBeEnabled()
  expect(await colour()).toBe(waiting)
})
