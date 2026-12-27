/* eslint-disable */
// Temporary measurement for PR #498, removed before the merge.
import { test } from '@playwright/test'
import { dataLoaded, trackReads } from './loaded.ts'
test.use({ locale: 'zh-CN' })
for (const wait of [false, true])
  for (let n = 0; n < 12; n += 1)
    test(`hold ${wait ? 'after' : 'before'} loaded ${String(n)}`, async ({ page }) => {
      await page.addInitScript(() => {
        const w = window as any
        w.P = new Map()
        w.D = []
        let id = 0
        const start = IDBDatabase.prototype.transaction
        IDBDatabase.prototype.transaction = function (...a: any[]) {
          const t = (start as any).apply(this, a)
          const k = id++
          w.P.set(k, `${Math.round(performance.now())} ${a[1]} ${[].concat(a[0]).join('+').slice(0, 45)}`)
          const end = () => { w.D.push(`${w.P.get(k)} >${Math.round(performance.now())}`); w.P.delete(k) }
          t.addEventListener('complete', end)
          t.addEventListener('abort', end)
          return t
        }
      })
      await page.goto('/')
      await page.getByRole('button', { name: '看示例数据' }).click()
      await page.getByTestId('demo-notice').waitFor()
      if (wait) await trackReads(page)
      await page.goto('/workout')
      await page.locator('[data-tab-screen="shown"]').waitFor({ state: 'attached' })
      if (wait) await dataLoaded(page)
      const hold = (only: string) =>
        page.evaluateHandle(async (table) => {
          const db = await new Promise<IDBDatabase>((r) => { const q = indexedDB.open('gainframe'); q.onsuccess = () => r(q.result) })
          const store = db.transaction([table], 'readwrite').objectStore(table)
          const s = { on: true }
          const k = () => { if (s.on) store.count().onsuccess = k; else db.close() }
          k()
          return s
        }, only)
      const m = await hold('meals')
      const f = await hold('foods')
      const at = await page.evaluate(() => Math.round(performance.now()))
      await page.getByRole('navigation').getByRole('link', { name: '饮食', exact: true }).click()
      await page.waitForTimeout(1200)
      await m.evaluate((s) => { s.on = false })
      const ok = await page.getByRole('link', { name: '手动添加' }).waitFor({ timeout: 4000 }).then(() => true, () => false)
      const [stuck, late, state] = await page.evaluate((from) => {
        const w = window as any
        return [[...w.P.values()], w.D.filter((d: string) => Number(d.split('>')[1]) > from), [...document.querySelectorAll('[data-tab-screen]')].map((e: any) => e.dataset.tabScreen + '/' + [...e.querySelectorAll('[data-settled]')].map((g: any) => g.dataset.settled)).join()]
      }, at)
      console.log(`HOLD ${wait ? 'after' : 'before'} ok=${String(ok)} at=${String(at)} ${state} stuck=${JSON.stringify(stuck)}${ok ? '' : ` done=${JSON.stringify(late)}`}`)
      await f.evaluate((s) => { s.on = false })
    })
