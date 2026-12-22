import { expect, type Page, test } from '@playwright/test'

// Diagnostic only, never merged: records what each tap hits on the two flows
// that fail now and then on WebKit.
test.use({ locale: 'zh-CN' })

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const log: string[] = []
    Object.assign(window, { tapLog: log })
    const name = (target: EventTarget | null) =>
      target instanceof Element
        ? (
            target.closest('a,button')?.getAttribute('aria-label') ??
            target.closest('a,button')?.textContent ??
            target.tagName
          ).slice(0, 20)
        : '?'
    const top = () =>
      [...document.querySelectorAll('button,a[href="/workout"]')]
        .filter((e) => ['加一组', '完成'].includes(e.textContent))
        .map((e) => Math.round(e.getBoundingClientRect().top))
        .join('/')
    for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click'])
      window.addEventListener(
        type,
        (event) => {
          const y = event instanceof MouseEvent ? Math.round(event.clientY) : 0
          log.push(
            `${performance.now().toFixed(0)} ${type} y=${String(y)} on=${name(event.target)} buttons at ${top()} scroll=${String(Math.round(scrollY))}`,
          )
        },
        true,
      )
  })
})

async function report(page: Page, label: string, ok: boolean) {
  const log = await page.evaluate(() => (window as unknown as { tapLog: string[] }).tapLog)
  console.log(`RESULT ${label} ${ok ? 'ok' : 'LOST'}\n  ${log.slice(ok ? -5 : -14).join('\n  ')}`)
}

async function start(page: Page) {
  await page.goto('/workout')
  await page.getByRole('button', { name: '开始训练' }).click()
  for (const name of ['杠铃卧推', '杠铃深蹲']) {
    await page.getByRole('button', { name: '添加动作' }).click()
    await page.getByRole('searchbox').fill(name)
    await page
      .getByRole('dialog')
      .getByRole('button', { name: new RegExp(`^${name}`) })
      .click()
    await expect(page.getByRole('dialog')).toBeHidden()
  }
}

test('two added sets', async ({ page }) => {
  await start(page)
  const bench = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: '杠铃卧推' }) })
    .last()
  await bench.getByRole('button', { name: '加一组' }).click()
  await bench.getByRole('button', { name: '加一组' }).click()
  const ok = await expect(bench.getByRole('button', { name: '完成第 3 组' }))
    .toBeVisible({ timeout: 3000 })
    .then(
      () => true,
      () => false,
    )
  await report(page, 'sets', ok)
})

test('done on the summary', async ({ page }) => {
  await start(page)
  await page
    .getByRole('main')
    .getByRole('button', { name: '完成第 1 组' })
    .last()
    .click()
  const rest = page.getByRole('dialog', { name: '组间休息' })
  await rest.getByRole('button', { name: '开始下一组' }).click()
  await expect(rest).toBeHidden()
  await page.getByRole('button', { name: '结束训练' }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: '结束', exact: true }).click()
  await expect(page).toHaveURL(/\/workout\/summary\/?#/)
  await page.getByRole('link', { name: '完成', exact: true }).click()
  const ok = await expect(page)
    .toHaveURL(/\/workout\/?$/, { timeout: 3000 })
    .then(
      () => true,
      () => false,
    )
  await report(page, 'done', ok)
})
