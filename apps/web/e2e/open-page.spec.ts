import { expect, type Locator, type Page, test } from '@playwright/test'

import { dataLoaded, trackReads } from './loaded.ts'

// iOS keeps a picture of the page as it was last painted when a history entry
// is added, and shows it while the user swipes back from the screen's edge. A
// row still pressed at that moment looks pressed on the way back (L-117).
test.use({ locale: 'zh-CN' })

declare global {
  interface Window {
    pressedWhenLeaving?: string[][]
    pressedOnScreen?: string[]
  }
}

// Notes the controls that look pressed in each painted frame, and which of
// them the screen showed each time a page is opened.
async function trackPresses(page: Page): Promise<void> {
  await page.addInitScript(() => {
    window.pressedWhenLeaving = []
    const afterPaint = new MessageChannel()
    afterPaint.port1.onmessage = () => {
      window.pressedOnScreen = [...document.querySelectorAll<HTMLElement>('a, button:enabled')]
        .filter((control) => {
          const { transform, opacity } = getComputedStyle(control)
          return new DOMMatrix(transform).a < 0.999 || Number(opacity) < 0.99
        })
        .map((control) => control.innerText)
    }
    const frame = () => {
      afterPaint.port2.postMessage(null)
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
    const pushState = window.history.pushState.bind(window.history)
    window.history.pushState = (...entry) => {
      window.pressedWhenLeaving?.push(window.pressedOnScreen ?? [])
      pushState(...entry)
    }
  })
}

// A finger's tap: held until the control looks pressed, then released.
async function press(page: Page, control: Locator): Promise<void> {
  await control.scrollIntoViewIfNeeded()
  await control.hover()
  await page.mouse.down()
  await expect.poll(() => page.evaluate(() => window.pressedOnScreen?.length)).toBe(1)
  await page.waitForTimeout(150)
  await page.mouse.up()
}

const opened: { what: string; from: string; control: (page: Page) => Locator; to: RegExp }[] = [
  {
    what: 'a row',
    from: '/settings',
    control: (page) => page.getByRole('link', { name: /诊断/ }),
    to: /\/settings\/diagnostics\/?$/,
  },
  {
    what: 'a tab',
    from: '/',
    control: (page) => page.getByRole('link', { name: '饮食', exact: true }),
    to: /\/food\/?$/,
  },
  {
    what: 'a button that writes first',
    from: '/workout',
    control: (page) => page.getByRole('button', { name: '开始训练' }),
    to: /\/workout\/session\/?$/,
  },
]

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test.describe(`motion: ${reducedMotion}`, () => {
    test.use({ contextOptions: { reducedMotion } })

    for (const { what, from, control, to } of opened) {
      test(`${what} no longer looks pressed when its page opens`, async ({ page }) => {
        await trackReads(page)
        await trackPresses(page)
        await page.goto(from)
        await dataLoaded(page)
        await press(page, control(page))
        await expect(page).toHaveURL(to)
        expect(await page.evaluate(() => window.pressedWhenLeaving)).toEqual([[]])
      })
    }
  })
}

test('a control that stays on the screen can be pressed again after it opened a page', async ({
  page,
}) => {
  await trackPresses(page)
  await page.goto('/')
  const food = page.getByRole('link', { name: '饮食', exact: true })
  await press(page, food)
  await expect(page).toHaveURL(/\/food\/?$/)
  await expect(page.locator('html')).not.toHaveAttribute('data-opening-page')
  await press(page, food)
  await expect(page).toHaveURL(/\/food\/?$/)
})
