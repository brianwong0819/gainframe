import { expect, type Page } from '@playwright/test'

// Rows written straight into the app's IndexedDB, for tests that need history
// the UI cannot create in one run (past days).

export const DAY_MS = 24 * 60 * 60 * 1000

// The time to count seeded days back from: an hour ago, or one minute past
// midnight when an hour ago was yesterday. A seed an hour before now lands on
// the day before the one intended during the first hour of the day, and the
// test then fails only at that time of day.
export function earlierToday(): number {
  const now = Date.now()
  return Math.max(now - 60 * 60 * 1000, new Date(now).setHours(0, 1, 0, 0))
}

// A UUIDv7 for `ms`, so seeded rows sort by time like the app's own.
export function uuidv7(ms: number): string {
  const hex = ms.toString(16).padStart(12, '0')
  const random = Array.from({ length: 20 }, () => Math.floor(Math.random() * 16).toString(16))
  const tail = random.join('')
  return `${hex.slice(0, 8)}-${hex.slice(8)}-7${tail.slice(0, 3)}-8${tail.slice(3, 6)}-${tail.slice(6, 18)}`
}

// Puts the rows of each table; the page must have opened the database first.
// Reload it afterwards: Dexie does not see this write, so a table the page has
// already read whole is answered from Dexie's cache, without the new rows.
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

// A current plan with one day of these exercises, `sets` sets each; returns its ID.
export async function putPlan(
  page: Page,
  dayName: string,
  exerciseIds: string[],
  sets: number,
): Promise<string> {
  const at = Date.parse('2026-11-01T00:00:00Z')
  const instant = new Date(at).toISOString()
  const row = { userId: null, deletedAt: null, createdAt: instant, updatedAt: instant }
  const planId = uuidv7(at)
  const planDayId = uuidv7(at + 1)
  await put(page, {
    plans: [{ ...row, id: planId, name: '我的计划', activatedAt: instant }],
    planDays: [{ ...row, id: planDayId, planId, name: dayName, position: 0 }],
    planItems: exerciseIds.map((exerciseId, position) => ({
      ...row,
      id: uuidv7(at + 2 + position),
      planId,
      planDayId,
      exerciseId,
      position,
      supersetGroup: null,
      targetSets: sets,
      repsMin: 8,
      repsMax: 12,
      restS: null,
      note: null,
    })),
  })
  return planId
}

// Stores a session whose access token is in the given Cognito groups, as the
// app does after sign-in, then reloads so the screens read it. The token is
// not signed: only the API verifies tokens, and the specs that reach an
// API (`sync.spec.ts`) run one that reads the user from the payload.
export function tokenFor(userId: string, groups: string[]): string {
  const payload = Buffer.from(JSON.stringify({ sub: userId, 'cognito:groups': groups }))
  return `header.${payload.toString('base64url')}.signature`
}

export async function signInAs(page: Page, groups: string[], userId = 'e2e-user') {
  // The app creates the database; opening it here first would make an empty one.
  await expect
    .poll(() =>
      page.evaluate(async () =>
        (await indexedDB.databases()).some(({ name }) => name === 'gainframe'),
      ),
    )
    .toBe(true)
  const session = {
    userId,
    email: 'e2e@example.com',
    accessToken: tokenFor(userId, groups),
    accessExpiresAt: '2099-01-01T00:00:00.000Z',
    refreshToken: 'refresh',
  }
  await page.evaluate(
    (value) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('gainframe')
        open.onerror = () => {
          reject(new Error('IndexedDB did not open'))
        }
        open.onsuccess = () => {
          const transaction = open.result.transaction('settings', 'readwrite')
          transaction.objectStore('settings').put({ key: 'authSession', value })
          transaction.oncomplete = () => {
            open.result.close()
            resolve()
          }
        }
      }),
    JSON.stringify(session),
  )
  await page.reload()
}

/**
 * A bulk whose weight stayed at 70 kg for the three weeks before `now` while
 * the food log matched its 2,800 kcal target. Every fourth day holds only a
 * lunch.
 */
export async function putFlatBulk(page: Page, now: number) {
  const base = { userId: null, deletedAt: null }
  const row = (at: Date) => {
    const instant = at.toISOString()
    return { ...base, id: uuidv7(at.getTime()), createdAt: instant, updatedAt: instant }
  }
  const set = new Date(now - 40 * DAY_MS)
  const profiles = [
    {
      ...row(set),
      proteinMode: 'fixed',
      proteinValue: 140,
      kcalTarget: 2800,
      sex: null,
      birthYear: null,
      heightCm: null,
      activityLevel: null,
      phase: 'bulk',
      timeZone: null,
      kcalTargetSetAt: null,
    },
  ]
  const bodyMetrics = []
  const meals = []
  const mealItems = []
  for (let ago = 0; ago < 21; ago += 1) {
    const at = new Date(now - ago * DAY_MS)
    const localDate = at.toLocaleDateString('en-CA')
    bodyMetrics.push({
      ...row(at),
      measuredAt: at.toISOString(),
      localDate,
      weightKg: 70,
      bodyFatPct: null,
      skeletalMuscleKg: null,
      fatMassKg: null,
      source: 'manual',
    })
    if (ago === 0) continue
    for (const mealType of ago % 4 === 0 ? ['lunch'] : ['lunch', 'dinner']) {
      const meal = { ...row(new Date(at.getTime() + 1)), localDate }
      meals.push({ ...meal, eatenAt: meal.createdAt, mealType, name: null, photoKey: null })
      mealItems.push({
        ...row(new Date(at.getTime() + 2)),
        mealId: meal.id,
        position: 0,
        name: 'Chicken rice',
        grams: 500,
        proteinG: 70,
        kcal: 1400,
        source: 'manual',
        aiRaw: null,
      })
    }
  }
  await put(page, { profiles, bodyMetrics, meals, mealItems })
}

// A PNG small enough to write out, standing in for a meal photo.
export const mealPhoto = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAGCAIAAABxZ0isAAAAEUlEQVR4nGM40ROAFTEMpAQAKq9OwUUQEEcAAAAASUVORK5CYII=',
  'base64',
)

// Stores a photo kept while offline whose estimate has arrived.
export async function keepEstimatedPhoto(page: Page, takenAt: Date) {
  await page.evaluate(
    ({ base64, taken }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('gainframe')
        open.onerror = () => {
          reject(new Error('IndexedDB did not open'))
        }
        open.onsuccess = () => {
          const takenAt = new Date(taken)
          const pad = (value: number) => String(value).padStart(2, '0')
          const localDate = `${String(takenAt.getFullYear())}-${pad(takenAt.getMonth() + 1)}-${pad(takenAt.getDate())}`
          const item = {
            name: 'Nasi lemak',
            entryId: null,
            grams: 300,
            proteinG: 18,
            kcal: 640,
            nutrients: 'model',
            confidence: 'medium',
            alternativeIds: [],
            raw: {
              seen: 'nasi lemak with egg',
              entryId: null,
              grams: 300,
              confidence: 'medium',
              alternativeIds: [],
              proteinPer100G: 6,
              kcalPer100G: 213,
            },
          }
          const transaction = open.result.transaction('pendingPhotos', 'readwrite')
          transaction.objectStore('pendingPhotos').put({
            id: '01960000-0000-7000-8000-0000000000aa',
            takenAt: takenAt.toISOString(),
            localDate,
            mealType: 'dinner',
            photo: { type: 'image/png', base64 },
            estimate: {
              dishName: 'Nasi lemak',
              photoIssue: null,
              items: [item],
              model: 'fake',
              promptVersion: 2,
            },
            stoppedBy: null,
          })
          transaction.oncomplete = () => {
            open.result.close()
            resolve()
          }
        }
      }),
    { base64: mealPhoto.toString('base64'), taken: takenAt.toISOString() },
  )
  await page.reload()
}
