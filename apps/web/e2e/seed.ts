import type { Page } from '@playwright/test'

// Rows written straight into the app's IndexedDB, for tests that need history
// the UI cannot create in one run (past days).

export const DAY_MS = 24 * 60 * 60 * 1000

// A UUIDv7 for `ms`, so seeded rows sort by time like the app's own.
export function uuidv7(ms: number): string {
  const hex = ms.toString(16).padStart(12, '0')
  const random = Array.from({ length: 20 }, () => Math.floor(Math.random() * 16).toString(16))
  const tail = random.join('')
  return `${hex.slice(0, 8)}-${hex.slice(8)}-7${tail.slice(0, 3)}-8${tail.slice(3, 6)}-${tail.slice(6, 18)}`
}

// Puts the rows of each table; the page must have opened the database first.
export async function put(page: Page, tables: Record<string, unknown[]>) {
  await page.evaluate(
    (values) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('gainframe')
        open.onerror = () => {
          reject(new Error('IndexedDB did not open'))
        }
        open.onsuccess = () => {
          const transaction = open.result.transaction(Object.keys(values), 'readwrite')
          for (const [name, rows] of Object.entries(values)) {
            for (const row of rows) transaction.objectStore(name).put(row)
          }
          transaction.oncomplete = () => {
            open.result.close()
            resolve()
          }
        }
      }),
    tables,
  )
}
