import { expect, type Page, test } from '@playwright/test'

// The guide that puts the app on the home screen (M7-40): each browser gets
// its own steps, and the installed app shows no way to it.
test.use({ locale: 'zh-CN' })

const iPhone =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)'

const browsers = [
  {
    name: 'Safari 27',
    userAgent: `${iPhone} Version/27.0 Mobile/15E148 Safari/604.1`,
    says: /地址栏左边/,
  },
  {
    name: 'Safari 26',
    userAgent: `${iPhone} Version/26.2 Mobile/15E148 Safari/604.1`,
    says: /地址栏右边的.*共享/,
  },
  {
    name: 'LinkedIn',
    userAgent: `${iPhone} Mobile/15E148 [LinkedInApp]/9.31`,
    says: /到 Safari 里打开/,
  },
  {
    name: 'Chrome on Android',
    userAgent:
      'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36',
    says: '点「安装并创建快捷方式」',
  },
  {
    name: 'a computer',
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36',
    says: /用手机扫一扫/,
  },
]

async function openGuide(page: Page) {
  await page
    .getByRole('button', { name: /^加到手机桌面/ })
    .first()
    .click()
  const sheet = page.getByRole('dialog', { name: '加到手机桌面' })
  await expect(sheet.locator('.sheet-panel')).toHaveCSS('opacity', '1')
  return sheet
}

for (const { name, userAgent, says } of browsers) {
  test.describe(name, () => {
    test.use({ userAgent })

    test('gets its own way to the home screen', async ({ page }) => {
      await page.goto('/about')
      const sheet = await openGuide(page)
      await expect(sheet.getByText(says)).toBeVisible()
      await sheet.getByText('为什么不在 App Store 和 Google Play？').click()
      await expect(sheet.getByText(/自用和测试阶段/)).toBeVisible()
      await sheet.getByRole('button', { name: '关闭' }).click()
      await expect(sheet).toBeHidden()
    })
  })
}

test.describe('the picture', () => {
  test.use({ userAgent: browsers[0]?.userAgent ?? '' })

  test('follows the step that is tapped', async ({ page }) => {
    await page.goto('/about')
    const sheet = await openGuide(page)
    const steps = sheet.getByRole('listitem').getByRole('button')
    await expect(steps.nth(0)).toHaveAttribute('aria-current', 'step')
    await steps.nth(2).click()
    await expect(steps.nth(2)).toHaveAttribute('aria-current', 'step')
    await expect(
      sheet.getByTestId('install-scene').getByText('作为网页 App 打开').locator('..'),
    ).toHaveCSS('opacity', '1')
  })
})

test("Android's own offer installs with one tap", async ({ page }) => {
  test.skip(!test.info().project.use.userAgent?.includes('Android'))
  await page.goto('/')
  await expect(page.getByRole('button', { name: /^加到手机桌面/ })).toBeEnabled()
  await page.evaluate(() => {
    const event = new Event('beforeinstallprompt', { cancelable: true })
    window.dispatchEvent(
      Object.assign(event, {
        prompt: () => {
          window.dispatchEvent(new Event('appinstalled'))
          return Promise.resolve()
        },
        userChoice: Promise.resolve({ outcome: 'accepted' }),
      }),
    )
  })
  const sheet = await openGuide(page)
  await sheet.getByRole('button', { name: '加到桌面' }).click()
  await expect(sheet.getByText(/已经加到桌面了/)).toBeVisible()
})

test('Today and Settings lead to the guide too', async ({ page }) => {
  for (const path of ['/', '/settings']) {
    await page.goto(path)
    await openGuide(page)
  }
})

// No browser under test can be told that it runs as an installed app, so the
// styles written for one are applied to the page instead.
test('the installed app shows no way to the guide', async ({ page }) => {
  for (const path of ['/', '/about', '/settings']) {
    await page.goto(path)
    const entry = page.getByRole('button', { name: /^加到手机桌面/ }).first()
    await expect(entry).toBeVisible()
    await page.evaluate(() => {
      const open = (rules: CSSRuleList) => {
        for (const rule of rules) {
          if (rule instanceof CSSMediaRule && rule.media.mediaText.includes('standalone')) {
            rule.media.mediaText = 'all'
          } else if (rule instanceof CSSGroupingRule) open(rule.cssRules)
        }
      }
      for (const sheet of document.styleSheets) open(sheet.cssRules)
    })
    await expect(entry).toBeHidden()
  }
})
