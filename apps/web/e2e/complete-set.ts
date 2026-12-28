import type { Page } from '@playwright/test'

/**
 * Completes the set in the panel. A loaded exercise never done before asks for
 * its weight first (M7-90); this leaves it at 0.
 */
export async function completePanelSet(page: Page) {
  const panel = page.locator('.set-panel')
  const button = panel.getByRole('button', { name: /^(完成第|填重量)/ })
  if ((await button.textContent()) === '填重量') {
    await button.click()
    await page.keyboard.press('Enter')
  }
  await panel.getByRole('button', { name: /^完成第/ }).click()
}
