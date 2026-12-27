/* eslint-disable */
// Temporary measurement for PR #498, removed before the merge.
import { test } from '@playwright/test'
import { eachFrame } from './frames.ts'
import { dataLoaded, trackReads } from './loaded.ts'
test.use({ locale: 'zh-CN' })
for (const mode of ['before', 'after', 'chain'])
  for (let n = 0; n < (mode === 'chain' ? 3 : 40); n += 1)
    test(`hold ${mode} loaded ${String(n)}`, async ({ page }) => {
      const wait = mode !== 'before'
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
      if (mode === 'chain')
        await page.evaluate(async () => {
          const db = await new Promise<IDBDatabase>((r) => { const q = indexedDB.open('gainframe'); q.onsuccess = () => r(q.result) })
          db.transaction([...db.objectStoreNames], 'readonly').objectStore('foods').count()
          db.transaction(['profiles', 'outbox'], 'readwrite').objectStore('profiles').count()
        })
      let ok = false
      const ms = n % 2 === 0 ? 300 : 1200
      await eachFrame(page, { selector: '[data-tab-screen="shown"]:has([data-settled="false"]) h1' }, async () => {
        await page.getByRole('navigation').getByRole('link', { name: '饮食', exact: true }).click()
        await page.waitForTimeout(ms)
        await m.evaluate((s) => { s.on = false })
        ok = await page.getByRole('link', { name: '手动添加' }).waitFor({ timeout: 4000 }).then(() => true, () => false)
      }).catch(() => undefined)
      const [stuck, late, state] = await page.evaluate((from) => {
        const w = window as any
        return [[...w.P.values()], w.D.filter((d: string) => Number(d.split('>')[1]) > from), [...document.querySelectorAll('[data-tab-screen]')].map((e: any) => e.dataset.tabScreen + '/' + [...e.querySelectorAll('[data-settled]')].map((g: any) => g.dataset.settled)).join()]
      }, at)
      console.log(`HOLD ${mode} ok=${String(ok)} at=${String(at)} ${state} stuck=${JSON.stringify(stuck)}${ok ? '' : ` done=${JSON.stringify(late)}`}`)
      await f.evaluate((s) => { s.on = false })
    })
