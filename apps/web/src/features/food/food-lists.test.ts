import { domainConfig, type LibraryFood, type PastFood } from '@gainframe/shared'
import { describe, expect, it } from 'vitest'

import { browseLists, libraryByName, searchLists } from './food-lists'

const food = (key: string, origin: LibraryFood['origin'], name = key): LibraryFood => ({
  key,
  origin,
  tableId: origin === 'own' ? null : key,
  foodId: origin === 'table' ? null : key,
  source: null,
  name,
  nameZh: null,
  nameEn: name,
  aliases: [],
  first: origin !== 'table',
  proteinPer100G: 10,
  kcalPer100G: 100,
  servings: [{ label: null, grams: 100 }],
})

// `day` is the December day the food was last eaten.
const eaten = (name: string, day: number): PastFood => ({
  name,
  grams: 100,
  proteinG: 10,
  kcal: 100,
  count: 1,
  lastAt: `2026-12-${day.toString().padStart(2, '0')}T04:00:00.000Z`,
})

const names = (foods: readonly { name: string }[]) => foods.map(({ name }) => name)
const browse = (given: Partial<Parameters<typeof browseLists>[0]>) =>
  browseLists({ library: [], past: [], mealType: 'lunch', noFoods: false, picks: [], ...given })

describe('libraryByName', () => {
  it("lets the user's food win a name shared with a table entry", () => {
    const byName = libraryByName([food('mine', 'own', 'Rice'), food('t1', 'table', 'rice ')])
    expect(byName.get('rice')?.key).toBe('mine')
  })
})

describe('browseLists', () => {
  const max = domainConfig.frequentFoods
  const past = Array.from({ length: max + 3 }, (_, index) =>
    eaten(`Food ${index.toString()}`, index + 1),
  )

  it('lists the most frequent foods, then the latest of the others', () => {
    const lists = browse({ past })
    expect(names(lists.frequent)).toEqual(names(past.slice(0, max)))
    expect(names(lists.recent)).toEqual(names(past.slice(max).toReversed()))
  })

  it('leaves a saved food out of its list when it is listed as eaten', () => {
    const library = [food('a', 'own', 'food 0'), food('b', 'own', 'Oats'), food('c', 'table')]
    expect(names(browse({ library, past }).mine)).toEqual(['Oats'])
  })

  it('offers the everyday foods of the meal only without a food of their own', () => {
    const library = domainConfig.starterFoods.lunch.map((id) => food(id, 'table'))
    expect(names(browse({ library, noFoods: true }).starters)).toEqual([
      ...domainConfig.starterFoods.lunch,
    ])
    expect(browse({ library }).starters).toEqual([])
  })

  it('keeps a table food chosen in a search, unless another list holds it', () => {
    const [starter] = domainConfig.starterFoods.lunch
    const library = [food(starter, 'table'), food('own', 'own', 'Oats')]
    const pick = (name: string, source: string) => ({ food: { name }, source })
    const picks = [pick('Tofu', 'table'), pick('oats', 'table'), pick(starter, 'table')]
    const chosen = (noFoods: boolean) =>
      browse({ library, noFoods, picks: [...picks, pick('Typed', 'manual')] }).chosen
    expect(chosen(false).map((picked) => picked.food.name)).toEqual(['Tofu', starter])
    expect(chosen(true).map((picked) => picked.food.name)).toEqual(['Tofu'])
  })
})

describe('searchLists', () => {
  it('shows each matching name once: own foods, logged ones, then the table', () => {
    const library = [
      food('own', 'own', 'Chicken rice'),
      food('t1', 'table', 'Chicken rice'),
      food('t2', 'table', 'Chicken soup'),
      food('t3', 'table', 'Chicken wing'),
      food('t4', 'table', 'Tofu'),
    ]
    const lists = searchLists(
      library,
      [eaten('Chicken rice', 1), eaten('chicken soup', 2), eaten('Oats', 3)],
      'chicken',
    )
    expect(lists.mine.map(({ key }) => key)).toEqual(['own'])
    expect(names(lists.logged)).toEqual(['chicken soup'])
    expect(lists.table.map(({ key }) => key)).toEqual(['t3'])
  })
})
