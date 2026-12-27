import type { Page } from '@playwright/test'

// A page has loaded once no IndexedDB transaction has been open this long and
// no `SettleGate` still hides its cards.
const READS_IDLE_MS = 150

/** Counts the page's open IndexedDB transactions; call before opening it. */
export async function trackReads(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const reads = { seen: 0, open: 0, lastEnd: 0 }
    Object.assign(window, { layoutReads: reads })
    const start: unknown = Reflect.get(IDBDatabase.prototype, 'transaction')
    if (typeof start !== 'function') throw new Error('no IndexedDB')
    IDBDatabase.prototype.transaction = function (...args) {
      const transaction: unknown = Reflect.apply(start, this, args)
      if (!(transaction instanceof IDBTransaction)) throw new Error('not a transaction')
      reads.seen += 1
      reads.open += 1
      const end = () => {
        reads.open -= 1
        reads.lastEnd = performance.now()
      }
      transaction.addEventListener('complete', end)
      transaction.addEventListener('abort', end)
      return transaction
    }
  })
}

/**
 * Waits until the page has read its data: every page reads at least the
 * settings, and a list read later is part of what the checks look at (L-077).
 * On a busy machine a pause between two reads can be longer than the idle time,
 * while the cards are still hidden, so the gates are asked too (L-143).
 */
export async function dataLoaded(page: Page): Promise<void> {
  await page.waitForFunction((idleMs) => {
    const { layoutReads } = window as unknown as {
      layoutReads: { seen: number; open: number; lastEnd: number }
    }
    return (
      layoutReads.seen > 0 &&
      layoutReads.open === 0 &&
      document.querySelector('[data-settled="false"]') === null &&
      performance.now() - layoutReads.lastEnd > idleMs
    )
  }, READS_IDLE_MS)
}

/** Holds back the page's scripts, so that a test acts on the prerendered page before React has hydrated it. */
export async function delayScripts(page: Page): Promise<void> {
  await page.route(/\/_next\/static\/chunks\/.+\.js$/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 400))
    await route.continue()
  })
}
