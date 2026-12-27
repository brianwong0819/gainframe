import { expect, type Locator, type Page, test } from '@playwright/test'
import { z } from 'zod'

import { openTwoYears } from './two-years'

// The pages that read the whole log, with two years of it on a phone four
// times slower than the machine the test runs on: no task may hold the page
// for long (M7-16, L-092). Before the fix the longest tasks took 350 to
// 1,050 ms and grew with the square of the log; after it, up to 240 ms.
// A slow runner passes on its best of three loads.
test.use({ locale: 'zh-CN' })

const LONGEST_TASK_MS = 400
const LOADS = 3
const CPU_SLOWDOWN = 4
const QUIET_MS = 1000

// Loads the page and returns its longest task once `ready` holds and the page
// has been idle for a moment.
async function longestTask(page: Page, path: string, ready: () => Promise<void>): Promise<number> {
  await page.goto('about:blank')
  await page.goto(path)
  await ready()
  await page.waitForFunction((quietMs) => {
    const tasks = Reflect.get(window, 'longTasks') as { end: number }[]
    return performance.now() - Math.max(0, ...tasks.map(({ end }) => end)) > quietMs
  }, QUIET_MS)
  const tasks = z
    .array(z.object({ ms: z.number() }))
    .parse(await page.evaluate((): unknown => Reflect.get(window, 'longTasks')))
  return Math.max(0, ...tasks.map(({ ms }) => ms))
}

test('two years of log never hold a page for long @timing', async ({ page, browserName }) => {
  // The CPU slowdown and long-task entries exist only in Chromium. The cost
  // measured is the app's own work, which every engine has to do.
  test.skip(browserName !== 'chromium', 'needs the Chromium DevTools protocol')
  test.setTimeout(180_000)

  const workouts = await openTwoYears(page)

  await page.addInitScript(() => {
    const tasks: { end: number; ms: number }[] = []
    Object.assign(window, { longTasks: tasks })
    new PerformanceObserver((list) => {
      for (const { startTime, duration } of list.getEntries()) {
        tasks.push({ end: startTime + duration, ms: duration })
      }
    }).observe({ type: 'longtask', buffered: true })
  })
  const devtools = await page.context().newCDPSession(page)
  await devtools.send('Emulation.setCPUThrottlingRate', { rate: CPU_SLOWDOWN })

  const main = page.getByRole('main')
  const visible = (locator: Locator) => () => expect(locator).toBeVisible({ timeout: 20_000 })
  const screens: { path: string; ready: () => Promise<void> }[] = [
    { path: '/', ready: visible(main.getByRole('button', { name: /^上周总结/ })) },
    { path: '/workout', ready: visible(main.getByRole('link', { name: /历史/ })) },
    {
      path: '/workout/history',
      // Every workout is drawn in the end, not only the first part.
      ready: () => expect(main.getByRole('listitem')).toHaveCount(workouts, { timeout: 20_000 }),
    },
    { path: '/progress', ready: visible(main.locator('a[href^="/progress/journey"]')) },
    { path: '/progress/weight', ready: visible(main.locator('svg[role="img"]').first()) },
    { path: '/progress/journey', ready: visible(main.locator('a[href^="/progress/known"]')) },
    { path: '/progress/known', ready: visible(main.getByRole('listitem').first()) },
  ]
  for (const { path, ready } of screens) {
    await test.step(path, async () => {
      const loads: number[] = []
      while (loads.length < LOADS && Math.min(...loads) >= LONGEST_TASK_MS) {
        loads.push(await longestTask(page, path, ready))
      }
      expect(Math.min(...loads), `longest task of ${path} in ms: ${loads.join(', ')}`).toBeLessThan(
        LONGEST_TASK_MS,
      )
    })
  }
})
