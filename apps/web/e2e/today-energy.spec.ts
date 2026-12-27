import { expect, type Page, test } from '@playwright/test'

import { DAY_MS, put, uuidv7 } from './seed'

// ROADMAP M4-03: logging a meal on Today rolls its numbers to their new values,
// and the energy gauge splits at maintenance (the bulking target of 2,800 kcal
// less the planned 300 kcal: 2,500 kcal). ROADMAP M4-19: the day still going
// says what is left to the target, a day that is over how it ended.
test.use({ locale: 'zh-CN', timezoneId: 'Asia/Kuala_Lumpur' })

const NOW = new Date('2026-12-02T15:00:00+08:00')

// A 140 g, 2,800 kcal bulking target; chicken breast at lunch on the three days
// before, which makes it a habit food; and today's lunch of 40 g and 1,500 kcal.
async function seed(page: Page) {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '体重' })).toBeVisible()
  const base = { userId: null, deletedAt: null }
  const row = (at: Date) => {
    const instant = at.toISOString()
    return { ...base, createdAt: instant, updatedAt: instant }
  }
  const lunch = (daysAgo: number, item: { name: string; proteinG: number; kcal: number }) => {
    const at = new Date(NOW.getTime() - daysAgo * DAY_MS - 2.5 * 60 * 60 * 1000)
    const mealId = uuidv7(at.getTime())
    const localDate = `2026-12-${String(2 - daysAgo).padStart(2, '0')}`
    return {
      meal: {
        ...row(at),
        id: mealId,
        eatenAt: at.toISOString(),
        localDate,
        mealType: 'lunch',
        name: null,
        photoKey: null,
      },
      item: {
        ...row(at),
        id: uuidv7(at.getTime() + 1),
        mealId,
        position: 0,
        grams: 130,
        source: 'manual',
        aiRaw: null,
        ...item,
      },
    }
  }
  const chicken = { name: '鸡胸肉', proteinG: 40, kcal: 215 }
  const lunches = [
    lunch(3, chicken),
    lunch(2, chicken),
    lunch(1, chicken),
    lunch(0, { name: '炒饭', proteinG: 40, kcal: 1500 }),
  ]
  await put(page, {
    profiles: [
      {
        ...row(new Date('2026-11-01T08:00:00+08:00')),
        id: uuidv7(Date.parse('2026-11-01T08:00:00+08:00')),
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
    ],
    meals: lunches.map(({ meal }) => meal),
    mealItems: lunches.map(({ item }) => item),
  })
  await page.reload()
}

// The scale of the fill of the energy gauge's part that starts at `from` kcal,
// from its computed transform matrix.
function fillScale(page: Page, from: number) {
  return page
    .getByTestId(`energy-fill-${String(from)}`)
    .evaluate((element) => new DOMMatrix(getComputedStyle(element).transform).a)
}

test('logging a meal on Today rolls the protein, energy and energy left to their new values', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW)
  await seed(page)
  const card = page.locator('section').filter({ hasText: '用你常吃的补上' })
  await expect(card).toContainText('还差100')
  await expect(card).toContainText('热量 1,500 / 2,800 kcal')
  await expect(card).toContainText('还差 1,300 kcal')
  // Up to maintenance in the first part; the surplus part is still empty.
  await expect.poll(() => fillScale(page, 0)).toBeCloseTo(1500 / 2500, 2)
  await expect.poll(() => fillScale(page, 2500)).toBeCloseTo(0, 2)

  await card.getByRole('button', { name: '记一份鸡胸肉' }).click()
  await expect(card).toContainText('还差60')
  await expect(card).toContainText('热量 1,715 / 2,800 kcal')
  await expect(card).toContainText('还差 1,085 kcal')
  await expect.poll(() => fillScale(page, 0)).toBeCloseTo(1715 / 2500, 2)
})

// A digit that rolls away shares the cell of the one that follows it. The number
// clips both, unless one is positioned against something outside (seen in M4-19).
test('a digit rolling away stays inside its number', async ({ page }) => {
  await page.clock.setFixedTime(NOW)
  await seed(page)
  await page.goto('/food')
  await expect(page.getByText('还差 1,300 kcal')).toBeVisible()
  await page.evaluate(() => {
    const inside: boolean[] = []
    Object.assign(window, { leavingInside: inside })
    new MutationObserver(() => {
      for (const digit of document.querySelectorAll('.inline-grid > :not(:only-child)')) {
        const number = digit.parentElement?.parentElement
        if (!number) continue
        const { left, right } = digit.getBoundingClientRect()
        const clip = number.getBoundingClientRect()
        inside.push(
          getComputedStyle(number).overflow === 'hidden' &&
            getComputedStyle(digit).position === 'static' &&
            left > clip.left - 1 &&
            right < clip.right + 1,
        )
      }
    }).observe(document.body, { subtree: true, childList: true, attributes: true })
  })
  await page.getByRole('button', { name: '前一天' }).click()
  await expect(page.getByText('比维持少 2,285 kcal')).toBeVisible()
  const inside = await page.evaluate(
    () => (window as unknown as { leavingInside: boolean[] }).leavingInside,
  )
  expect(inside.length).toBeGreaterThan(0)
  expect(inside).not.toContain(false)
})

test('a day that is over says how far below maintenance it ended', async ({ page }) => {
  await page.clock.setFixedTime(NOW)
  await seed(page)
  await page.goto('/food')
  await expect(page.getByText('还差 1,300 kcal')).toBeVisible()
  await page.getByRole('button', { name: '前一天' }).click()
  await expect(page.getByText('热量 215 / 2,800 kcal')).toBeVisible()
  await expect(page.getByText('比维持少 2,285 kcal')).toBeVisible()
})
