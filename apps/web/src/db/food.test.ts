import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { localDateSchema } from '@gainframe/shared'

import {
  foodDay,
  foodHabits,
  type FoodValues,
  habitFoods,
  knownFoods,
  logMeal,
  mealToOffer,
  moveMeal,
  type NewMealItem,
  removeFood,
  saveFood,
  savedFoods,
} from './food'
import { createRepositories } from './repositories'
import { GainframeDb } from './schema'

const KL = 'Asia/Kuala_Lumpur'
const day = localDateSchema.parse('2026-11-22')

let db: GainframeDb
let clock: Date
let repos: ReturnType<typeof createRepositories>

beforeEach(() => {
  db = new GainframeDb('test', { indexedDB: new IDBFactory(), IDBKeyRange })
  clock = new Date('2026-11-22T04:00:00.000Z')
  repos = createRepositories(db, () => clock)
})

afterEach(() => {
  db.close()
})

const food = (name: string, proteinG: number, kcal: number): NewMealItem => ({
  name,
  grams: 100,
  proteinG,
  kcal,
  source: 'manual',
  aiRaw: null,
})

describe('food log', () => {
  it('logs a meal with its items in order and counts it for the local day', async () => {
    // 23:30 UTC on the 21st is 07:30 on the 22nd in Kuala Lumpur.
    const meal = await logMeal(db, repos, {
      eatenAt: '2026-11-21T23:30:00.000Z',
      timeZone: KL,
      mealType: 'breakfast',
      items: [food('Egg', 6, 70), food('Toast', 4, 120)],
    })
    expect(meal.localDate).toBe('2026-11-22')

    const { meals, totals } = await foodDay(db, day)
    expect(meals.map(({ items }) => items.map((item) => item.name))).toEqual([['Egg', 'Toast']])
    expect(totals).toEqual({ proteinG: 10, kcal: 190 })
    expect(await db.outbox.count()).toBe(3)
    expect(meal.name).toBeNull()
  })

  it('moves a meal to another day, its totals with it and its items untouched', async () => {
    const meal = await logMeal(db, repos, {
      eatenAt: '2026-11-22T04:30:00.000Z',
      timeZone: KL,
      mealType: 'lunch',
      items: [food('Egg', 6, 70)],
    })
    const before = await db.mealItems.toArray()
    const dayBefore = localDateSchema.parse('2026-11-21')

    await moveMeal(repos, meal, dayBefore, KL, clock.toISOString())

    expect((await foodDay(db, day)).totals).toEqual({ proteinG: 0, kcal: 0 })
    const moved = await foodDay(db, dayBefore)
    expect(moved.totals).toEqual({ proteinG: 6, kcal: 70 })
    // 13:00 in Kuala Lumpur, the usual time of a lunch.
    expect(moved.meals[0]?.meal.eatenAt).toBe('2026-11-21T05:00:00.000Z')
    expect(await db.mealItems.toArray()).toEqual(before)
  })

  it("keeps an estimate's dish name as the meal's name", async () => {
    const meal = await logMeal(db, repos, {
      eatenAt: '2026-11-22T04:30:00.000Z',
      timeZone: KL,
      mealType: 'lunch',
      name: 'Chicken rice',
      items: [food('Roast chicken rice', 28, 630)],
    })
    expect(meal.name).toBe('Chicken rice')
  })

  it('lists the newest meal first and leaves out deleted meals', async () => {
    const lunch = await logMeal(db, repos, {
      eatenAt: '2026-11-22T04:00:00.000Z',
      timeZone: KL,
      mealType: 'lunch',
      items: [food('Chicken rice', 32, 610)],
    })
    clock = new Date('2026-11-22T11:00:00.000Z')
    const dinner = await logMeal(db, repos, {
      eatenAt: '2026-11-22T11:00:00.000Z',
      timeZone: KL,
      mealType: 'dinner',
      items: [food('Fish soup', 28, 350)],
    })
    const snack = await logMeal(db, repos, {
      eatenAt: '2026-11-22T08:00:00.000Z',
      timeZone: KL,
      mealType: 'snack',
      items: [food('Milo', 3, 120)],
    })
    await repos.meals.remove(snack.id)

    const { meals, totals } = await foodDay(db, day)
    expect(meals.map(({ meal }) => meal.id)).toEqual([dinner.id, lunch.id])
    expect(totals).toEqual({ proteinG: 60, kcal: 960 })
    expect((await knownFoods(db, 'recent')).map((known) => known.name)).toEqual([
      'Fish soup',
      'Chicken rice',
    ])
  })
})

const scoop = (proteinPer100G: number): FoodValues => ({
  name: 'Whey',
  proteinPer100G,
  kcalPer100G: 371,
  servings: [{ label: '1 scoop', grams: 35 }],
})
const wheyEntry = { id: null, tableId: 'usda-173180' }

describe('food library', () => {
  it('keeps one edit per table entry and queues each change for sync', async () => {
    const first = await saveFood(db, repos, wheyEntry, scoop(60))
    clock = new Date('2026-11-22T05:00:00.000Z')
    const second = await saveFood(db, repos, wheyEntry, scoop(68.6))
    expect(second.id).toBe(first.id)
    expect(await savedFoods(db)).toEqual([second])
    expect((await db.outbox.toArray()).filter((entry) => entry.table === 'foods')).toHaveLength(2)
  })

  it('restores a table entry by deleting its edits', async () => {
    await saveFood(db, repos, wheyEntry, scoop(68.6))
    await removeFood(db, repos, wheyEntry)
    expect(await savedFoods(db)).toEqual([])
    expect((await db.foods.toArray()).every((row) => row.deletedAt !== null)).toBe(true)
  })

  it('keeps an edit of an entry that left the table, on the entry that replaced it', async () => {
    const samosa = { id: null, tableId: 'myfcd-R216012' }
    const old = await repos.foods.create({ ...scoop(5), tableId: 'sgfoodid-F05020106' })
    expect(await savedFoods(db)).toEqual([{ ...old, tableId: samosa.tableId }])

    expect((await saveFood(db, repos, samosa, scoop(6))).id).toBe(old.id)
    await removeFood(db, repos, samosa)
    expect(await savedFoods(db)).toEqual([])
  })

  it('creates and deletes an own food', async () => {
    const own = await saveFood(db, repos, { id: null, tableId: null }, scoop(70))
    expect(own.tableId).toBeNull()
    await removeFood(db, repos, { id: own.id, tableId: null })
    expect(await savedFoods(db)).toEqual([])
  })

  it('gives a frequent food the figures of the saved food of that name, past meals unchanged', async () => {
    await logMeal(db, repos, {
      eatenAt: '2026-11-22T04:00:00.000Z',
      timeZone: KL,
      mealType: 'snack',
      items: [{ ...food('Whey', 17, 108), grams: 30 }],
    })
    await saveFood(db, repos, wheyEntry, scoop(68.6))

    const [frequent] = await knownFoods(db, 'frequent')
    expect(frequent?.grams).toBe(30)
    expect(frequent?.proteinG).toBeCloseTo(20.58, 2)
    expect((await foodDay(db, day)).totals).toEqual({ proteinG: 17, kcal: 108 })
  })

  it('lists a food as a habit only once it was eaten on three different local days', async () => {
    const eat = (eatenAt: string) =>
      logMeal(db, repos, {
        eatenAt,
        timeZone: KL,
        mealType: 'lunch',
        items: [food('Egg', 6, 78)],
      })
    await eat('2026-11-20T04:00:00.000Z')
    await eat('2026-11-22T04:00:00.000Z')
    await eat('2026-11-22T10:00:00.000Z')
    expect(await habitFoods(db, day)).toEqual([])
    // 16:30 UTC is 00:30 the next day in Kuala Lumpur: a third local day.
    await eat('2026-11-22T16:30:00.000Z')
    expect((await habitFoods(db, localDateSchema.parse('2026-11-23'))).map((f) => f.name)).toEqual([
      'Egg',
    ])
  })

  it('gives each habit day with its meal type, leaving out deleted meals', async () => {
    const eat = (eatenAt: string, mealType: 'lunch' | 'dinner') =>
      logMeal(db, repos, { eatenAt, timeZone: KL, mealType, items: [food('Egg', 6, 78)] })
    await eat('2026-11-20T04:00:00.000Z', 'lunch')
    await eat('2026-11-21T11:00:00.000Z', 'dinner')
    const gone = await eat('2026-11-21T04:00:00.000Z', 'lunch')
    await db.meals.update(gone.id, { deletedAt: '2026-11-21T05:00:00.000Z' })
    expect(
      (await foodHabits(db, day)).history.map((e) => [e.localDate, e.mealType]).toSorted(),
    ).toEqual([
      ['2026-11-20', 'lunch'],
      ['2026-11-21', 'dinner'],
    ])
  })
})

describe('meal to offer', () => {
  // `names` at `mealType` on `date` at 08:00 in Kuala Lumpur.
  const eat = (date: string, names: string[], mealType: 'breakfast' | 'lunch' = 'breakfast') =>
    logMeal(db, repos, {
      eatenAt: `${date}T00:00:00.000Z`,
      timeZone: KL,
      mealType,
      items: names.map((name) => food(name, 6, 78)),
    })
  // Egg and milk from the 13th to the 20th, bread on three of those days.
  const eightBreakfasts = async () => {
    for (let date = 13; date <= 20; date += 1) {
      await eat(`2026-11-${String(date)}`, date > 17 ? ['Egg', 'Milk', 'Bread'] : ['Egg', 'Milk'])
    }
  }
  const names = async (mealType: 'breakfast' | 'lunch') => {
    const offer = await mealToOffer(db, day, mealType)
    return offer === null ? null : [offer.from, ...offer.items.map((item) => item.name)]
  }

  it("offers the usual breakfast rather than yesterday's, even after a day without one", async () => {
    await eightBreakfasts()
    expect(await names('breakfast')).toEqual(['usual', 'Egg', 'Milk'])
    await eat('2026-11-21', ['Bread'])
    expect(await names('breakfast')).toEqual(['usual', 'Egg', 'Milk'])
  })

  it("offers yesterday's routine meal while no usual breakfast is known, and at other meals", async () => {
    for (const date of ['2026-11-19', '2026-11-20', '2026-11-21']) {
      await eat(date, ['Egg'])
      await eat(date, ['Rice'], 'lunch')
    }
    expect(await names('breakfast')).toEqual(['yesterday', 'Egg'])
    expect(await names('lunch')).toEqual(['yesterday', 'Rice'])
  })

  it('offers nothing once today has a breakfast, and again after it is deleted', async () => {
    await eightBreakfasts()
    const meal = await eat('2026-11-22', ['Toast'])
    expect(await names('breakfast')).toBeNull()
    await repos.meals.remove(meal.id)
    expect(await names('breakfast')).toEqual(['usual', 'Egg', 'Milk'])
  })

  it('takes the figures of the saved food of that name', async () => {
    await eightBreakfasts()
    await saveFood(
      db,
      repos,
      { id: null, tableId: null },
      { name: 'Egg', servings: [{ label: '1', grams: 100 }], proteinPer100G: 13, kcalPer100G: 150 },
    )
    const offer = await mealToOffer(db, day, 'breakfast')
    expect(offer?.items[0]).toMatchObject({ name: 'Egg', proteinG: 13, kcal: 150 })
  })
})
