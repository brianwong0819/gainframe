import type { Page } from '@playwright/test'

import { DAY_MS } from './seed'

// Moves the date of every page opened from now on, on top of earlier moves, and
// leaves the clock animations run on alone, which `page.clock` does not (L-148).
export async function daysPass(page: Page, days: number) {
  await page.addInitScript((ms) => {
    window.Date = new Proxy(Date, {
      construct: (target, args) =>
        Reflect.construct(target, args.length === 0 ? [target.now() + ms] : args) as Date,
      get: (target, key): unknown =>
        key === 'now' ? () => target.now() + ms : Reflect.get(target, key),
    })
  }, days * DAY_MS)
}
