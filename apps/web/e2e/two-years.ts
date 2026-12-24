import { expect, type Page } from '@playwright/test'

import { DAY_MS } from './seed'

// The sample covers eight weeks; twelve earlier copies make two years.
const COPIES = 12
const SAMPLE_DAYS = 56

// Copies the sample's log back in time, each copy with its own IDs, and
// returns how many workouts the device then holds. Reload before reading them
// (L-093).
export async function repeatSample(page: Page): Promise<number> {
  return page.evaluate(
    async ({ copies, shiftMs }) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const open = indexedDB.open('gainframe')
        open.onsuccess = () => {
          resolve(open.result)
        }
        open.onerror = () => {
          reject(new Error('IndexedDB did not open'))
        }
      })
      const tables = [
        'workouts',
        'workoutExercises',
        'workoutSets',
        'meals',
        'mealItems',
        'bodyMetrics',
      ]
      const ids = new Set(['id', 'workoutId', 'workoutExerciseId', 'mealId'])
      const instants = new Set(['startedAt', 'endedAt', 'completedAt', 'eatenAt', 'measuredAt'])
      const back = (text: string, copy: number) =>
        new Date(Date.parse(text) - copy * shiftMs).toISOString()
      const shifted = (row: Record<string, unknown>, copy: number) =>
        Object.fromEntries(
          Object.entries(row).map(([key, value]) => {
            if (typeof value !== 'string') return [key, value]
            // The copy's number replaces the ID's variant and next three digits,
            // and its version becomes 8: the app only makes version 7, so a copy
            // never takes the ID of a row of the sample (L-116).
            if (ids.has(key)) {
              return [
                key,
                `${value.slice(0, 14)}8${value.slice(15, 19)}8${String(copy).padStart(3, '0')}${value.slice(23)}`,
              ]
            }
            if (instants.has(key)) return [key, back(value, copy)]
            return [key, key === 'localDate' ? back(value, copy).slice(0, 10) : value]
          }),
        )
      const transaction = db.transaction(tables, 'readwrite')
      let workouts = 0
      for (const name of tables) {
        const store = transaction.objectStore(name)
        const all = store.getAll()
        all.onsuccess = () => {
          const rows = all.result as Record<string, unknown>[]
          for (const row of rows) {
            for (let copy = 1; copy <= copies; copy += 1) store.put(shifted(row, copy))
          }
          if (name === 'workouts') workouts = rows.length * (copies + 1)
        }
      }
      await new Promise<void>((resolve, reject) => {
        transaction.oncomplete = () => {
          resolve()
        }
        transaction.onabort = () => {
          reject(new Error('The copies were not stored'))
        }
      })
      db.close()
      return workouts
    },
    { copies: COPIES, shiftMs: SAMPLE_DAYS * DAY_MS },
  )
}

/**
 * Loads the sample data on Today (in Chinese), then stretches it to two years.
 * Returns the number of workouts; reload before reading them (L-093).
 */
export async function openTwoYears(page: Page): Promise<number> {
  await page.goto('/')
  await page.getByRole('button', { name: '看示例数据' }).click()
  await expect(page.getByTestId('demo-notice')).toBeVisible()
  const workouts = await repeatSample(page)
  expect(workouts).toBeGreaterThan(250)
  return workouts
}
