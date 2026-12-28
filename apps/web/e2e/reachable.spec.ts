import { expect, type Page, test } from '@playwright/test'

import { dataLoaded, trackReads } from './loaded.ts'
import { pages } from './pages.ts'

// Every page can be reached by links from the tabs, with no data and with the
// sample's eight weeks (L-099). A page that a link does not open is named here
// with the reason, so a page that loses its way in fails the test, and so does
// a reason that no longer holds.
test.use({ locale: 'zh-CN' })

// Opened by a button that first writes a row or picks a file, or by the
// account, which this build has no sign-in for.
const byButton = {
  'workout-session': '开始训练',
  'workout-summary': 'finishing a workout',
  'food-photo': '拍照',
  'food-describe': '写一句话来记',
  'sign-in': 'needs sign-in configured',
  account: 'needs sign-in configured',
  admin: 'the owner opens it by its address; the app links to it nowhere',
}

// On an empty device the card that leads to the page says what will appear
// there and has the button that logs the first of it.
const afterFirstData = {
  journey: 'a finished workout',
  volume: 'a finished workout',
  'exercise-progress': 'a finished workout',
  'past-workout': 'a finished workout',
  protein: 'targets and a meal',
  plan: 'a plan',
}

const routeOf = (href: string) => href.replace(/#.*/, '').replace(/(.)\/$/, '$1')

// The names of the pages no chain of links from Today leads to. Back links do
// not count: they are on the page that has to be found.
async function unreachable(page: Page): Promise<string[]> {
  const found = new Set(['/'])
  const queue = ['/']
  for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
    // A document for each page, also when only the fragment differs.
    await page.goto('about:blank')
    await page.goto(next)
    await dataLoaded(page)
    const hrefs = await page
      .locator('a[href^="/"]:not([data-back-link]):visible')
      .evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? ''))
    for (const href of hrefs) {
      if (found.has(routeOf(href))) continue
      found.add(routeOf(href))
      queue.push(href)
    }
  }
  return pages
    .filter(({ path }) => !path.startsWith('/dev/') && !found.has(path))
    .map(({ name }) => name)
    .toSorted()
}

test('every page has a way in on an empty device', async ({ page }) => {
  test.slow()
  await trackReads(page)
  expect(await unreachable(page)).toEqual(
    Object.keys({ ...byButton, ...afterFirstData }).toSorted(),
  )
})

test('every page has a way in with eight weeks of data', async ({ page }) => {
  test.slow()
  await trackReads(page)
  await page.goto('/')
  await page.getByRole('button', { name: '看示例数据' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
  expect(await unreachable(page)).toEqual(Object.keys(byButton).toSorted())
})

// Measuring on Progress must show its verdict there too, not only on the
// weight page.
test('the first measurement on Progress brings the muscle card with it', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: /^进度/ }).click()
  await expect(page.getByRole('heading', { name: '进度', level: 1 })).toBeVisible()
  await expect(page.getByRole('heading', { name: '涨的是不是肌肉' })).toHaveCount(0)
  await page.getByRole('button', { name: '记围度' }).click()
  const sheet = page.getByRole('dialog', { name: '记围度' })
  const arm = sheet.getByLabel('左臂（厘米）')
  await arm.fill('34')
  await arm.press('Enter')
  await expect(arm).toHaveValue('34.0')
  await sheet.getByRole('button', { name: '记下 1 个部位' }).click()
  await expect(sheet).toBeHidden()
  await expect(page.getByRole('heading', { name: '涨的是不是肌肉' })).toBeVisible()
})
