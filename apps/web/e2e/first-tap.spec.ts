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
