import { describe, expect, it } from 'vitest'

import { foodTableEntrySchema, type MyfcdRow } from '../schemas/food-table.ts'
import {
  buildFoodTable,
  dedupeMyfcd,
  FOOD_TABLE,
  MYFCD_ROWS,
  myfcdNames,
  SGFOODID_ROWS,
  USDA_ROWS,
} from './food-table.ts'
import { domainConfig } from '../config.ts'
import { searchByName } from '../domain/name-search.ts'
import { MYFCD_CURATION } from './myfcd-curation.ts'
import { currentEntryId, entryIdsOf } from './replaced-entries.ts'
import { SGFOODID_CURATION } from './sgfoodid-curation.ts'
import { USDA_CURATION } from './usda-curation.ts'

const row = (overrides: Partial<MyfcdRow>): MyfcdRow => ({
  database: 'FCD1997',
  code: '1',
  name: 'Rice, cooked (Nasi)',
  category: 'Cereals',
  ediblePortionG: 100,
  kcal: 130,
  proteinG: 2.3,
  fatG: 0.1,
  carbG: 30,
  servings: [],
  sourceUrl: 'https://myfcd.moh.gov.my/',
  ...overrides,
})

describe('FOOD_TABLE', () => {
  it('matches the entry schema', () => {
    for (const entry of FOOD_TABLE) {
      expect(foodTableEntrySchema.safeParse(entry).error).toBeUndefined()
    }
  })

  it('has unique ids and unique Chinese names', () => {
    expect(new Set(FOOD_TABLE.map((entry) => entry.id)).size).toBe(FOOD_TABLE.length)
    expect(new Set(FOOD_TABLE.map((entry) => entry.nameZh)).size).toBe(FOOD_TABLE.length)
  })

  it('has every everyday food of a new user, each once in its meal', () => {
    const ids = new Set(FOOD_TABLE.map((entry) => entry.id))
    for (const starters of Object.values(domainConfig.starterFoods)) {
      expect(starters.filter((id) => !ids.has(id))).toEqual([])
      expect(new Set(starters).size).toBe(starters.length)
    }
  })

  // One food from two sources gives a search two answers with different figures.
  // Word order and punctuation do not make a name different.
  it('lists a food from one source only', () => {
    // MyFCD names every banana cultivar "Banana"; USDA's is the plain one.
    const plainBanana = 'usda-173944'
    const sources = new Map<string, Set<string>>()
    for (const { id, nameEn, source } of FOOD_TABLE) {
      if (id === plainBanana) continue
      const words = nameEn.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []
      const key = words.toSorted().join(' ')
      sources.set(key, (sources.get(key) ?? new Set()).add(source))
    }
    expect([...sources].filter(([, from]) => from.size > 1).map(([key]) => key)).toEqual([])
  })

  it('curates every source row, and every curation entry names a source row', () => {
    const myfcdCodes = new Set(dedupeMyfcd(MYFCD_ROWS).map((source) => source.code))
    const usdaIds = new Set(USDA_ROWS.map((source) => String(source.fdcId)))
    expect(new Set(Object.keys(MYFCD_CURATION))).toEqual(myfcdCodes)
    expect(new Set(Object.keys(USDA_CURATION))).toEqual(usdaIds)
    expect(new Set(Object.keys(SGFOODID_CURATION))).toEqual(
      new Set(SGFOODID_ROWS.map((source) => source.code)),
    )
  })

  // A misread page or unit shows as energy far from the protein, fat and
  // carbohydrate it is made of (4, 9 and 4 kcal per gram).
  it('takes only source rows whose energy agrees with their macronutrients', () => {
    // SG FoodID rows whose energy disagrees are left out in their curation.
    const included = SGFOODID_ROWS.filter((row) => !('skip' in (SGFOODID_CURATION[row.code] ?? {})))
    const disagree = [...MYFCD_ROWS, ...USDA_ROWS, ...included].filter(
      ({ kcal, proteinG, fatG, carbG }) => {
        if (proteinG === null || fatG === null || carbG === null) return false
        const atwater = 4 * proteinG + 9 * fatG + 4 * carbG
        return Math.abs(atwater - kcal) > Math.max(25, 0.15 * kcal)
      },
    )
    expect(disagree).toEqual([])
  })

  it('throws on a source row without a curation entry', () => {
    expect(() => buildFoodTable([row({ code: 'unknown' })], [], [])).toThrow('No curation')
  })
})

describe('replaced entries', () => {
  const ids = new Set(FOOD_TABLE.map((entry) => entry.id))

  it.each([
    ['sgfoodid-F04010018', 'Langsat'],
    ['sgfoodid-F04010061', 'Salak'],
    ['sgfoodid-F11090040', 'Mysore pak'],
    ['sgfoodid-F05010002', 'Idli'],
    ['sgfoodid-F14080009', 'Coleslaw'],
    ['sgfoodid-F05020106', 'Samosa'],
    ['usda-169097', 'Orange'],
  ])('%s resolves to the remaining %s', (removed, nameEn) => {
    expect(ids.has(removed)).toBe(false)
    expect(FOOD_TABLE.find((entry) => entry.id === currentEntryId(removed))?.nameEn).toBe(nameEn)
  })

  it('replaces only entries that left the table, with entries still in it', () => {
    for (const { id } of FOOD_TABLE) {
      expect(currentEntryId(id)).toBe(id)
      for (const old of entryIdsOf(id).slice(1)) expect(ids.has(old)).toBe(false)
    }
    const replaced = [
      ...SGFOODID_ROWS.map((source) => `sgfoodid-${source.code}`),
      ...USDA_ROWS.map((source) => `usda-${String(source.fdcId)}`),
    ].filter((id) => currentEntryId(id) !== id)
    expect(replaced).toHaveLength(32)
    expect(replaced.every((id) => ids.has(currentEntryId(id)))).toBe(true)
  })

  it.each([
    ['咖喱角', '咖喱三角（Samosa）'],
    ['凉拌卷心菜', '凉拌包菜（Coleslaw）'],
    ['橙子', '橙'],
    ['goreng pisang', '炸香蕉'],
    ['薯片', '马铃薯片'],
    ['菠萝', '黄梨（菠萝）'],
    ['葱', '青葱'],
    ['熟糙米饭', '糙米饭'],
    ['熟藜麦', '藜麦（熟）'],
    ['水煮西兰花', '西兰花（熟）'],
    ['水煮菠菜', '菠菜（熟）'],
    ['低脂原味酸奶', '原味低脂酸奶'],
    ['欧芹', '香芹'],
    ['桃', '桃子'],
    ['西梅', '西梅干'],
    ['腌芒果', '甜腌芒果'],
    ['蜜饯芒果', '芒果干'],
    ['蜜饯菠萝', '黄梨蜜饯'],
    ['糖水菠萝罐头', '罐装糖水黄梨'],
    ['咸饼干', '咸味饼干'],
    ['印度米糕', '印度蒸米糕（Idli）'],
  ])('finds %s first by the name the removed entry had', (query, nameZh) => {
    expect(searchByName(FOOD_TABLE, query)[0]?.nameZh).toBe(nameZh)
  })
})

describe('myfcdNames', () => {
  it.each([
    ['Rice, cooked (Nasi)', 'Rice, cooked', ['Nasi']],
    ['Barley, pearl (Beras Belanda); Hordeum vulgare', 'Barley, pearl', ['Beras Belanda']],
    ['Maize (Jagung) Zea Mays', 'Maize', ['Jagung']],
    ['Walnut, dried; Juglans regia', 'Walnut, dried', []],
    ['(Capati)', 'Capati', []],
    ['BARLEY FLOUR (TEPUNG BARLI)', 'Barley flour', ['Tepung barli']],
    ['Ulam raja (Ulam raja) ; Cosmos caudatus', 'Ulam raja', []],
  ])('reads %s', (raw, en, aliases) => {
    expect(myfcdNames(raw)).toEqual({ en, aliases })
  })
})

describe('dedupeMyfcd', () => {
  it('keeps the 1997 row of a food the newer app repeats', () => {
    const older = row({ code: '101014' })
    const repeat = row({ database: 'myfcd97', code: '101014', name: 'Rice, cooked (Nasi) ' })
    expect(dedupeMyfcd([repeat, older])).toEqual([older])
  })

  it('keeps two foods that share a name but not their figures', () => {
    const product = row({ code: '222003', name: 'Beef burger', kcal: 237 })
    const fastFood = row({ code: '232001', name: 'Beef burger', kcal: 255 })
    expect(dedupeMyfcd([product, fastFood])).toEqual([product, fastFood])
  })
})

describe('searchByName over FOOD_TABLE', () => {
  const first = (query: string) => searchByName(FOOD_TABLE, query)[0]

  it('finds a food by its English, Chinese and Malay names', () => {
    expect(first('chicken breast meat')?.nameZh).toBe('鸡胸肉')
    expect(first('鸡蛋')?.nameEn).toBe('Hen egg, whole')
    expect(first('nasi lemak')?.nameZh).toBe('椰浆饭')
  })

  it('finds everyday Malaysian Chinese food by its local names', () => {
    expect(first('经济饭')?.nameZh).toMatch(/^杂饭/)
    expect(first('char kuey teow')?.nameZh).toMatch(/炒粿条/)
    expect(first('wantan mee')?.nameZh).toMatch(/^云吞面/)
    expect(first('肉骨茶')?.nameZh).toMatch(/肉骨茶/)
    expect(first('pan mee')?.nameZh).toMatch(/板面|面粉粿/)
  })
})
