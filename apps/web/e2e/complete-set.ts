import { expect, type Page } from '@playwright/test'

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

/**
 * Takes sets off the end of the open exercise until `keep` are left: an added
 * exercise brings as many as a plan item has (M7-91).
 */
export async function keepSets(page: Page, keep: number) {
  const rows = page.getByRole('button', { name: /^组 \d+$/ })
  await expect(rows.first()).toBeVisible()
  for (let n = await rows.count(); n > keep; n -= 1) {
    const row = page.getByRole('button', { name: `组 ${String(n)}`, exact: true })
    await row.click()
    await expect(row).toHaveAttribute('aria-pressed', 'true')
    await page.locator('.set-panel').getByRole('button', { name: '类型 · RPE' }).click()
    const sheet = page.getByRole('dialog')
    await sheet.getByRole('button', { name: '从这次训练删除这一组' }).click()
    await expect(sheet).toBeHidden()
    await expect(row).toHaveCount(0)
  }
}
