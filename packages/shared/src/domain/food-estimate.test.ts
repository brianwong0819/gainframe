import { describe, expect, it } from 'vitest'

import type { Food } from '../schemas/food.ts'
import type { VisionItem, VisionReply } from '../schemas/food-estimate.ts'
import type { FoodTableEntry } from '../schemas/food-table.ts'
import {
  oilSauceKcal,
  portionGrams,
  resolveEstimate,
  spreadKcal,
  visionReplyIssues,
  withFoodEdits,
} from './food-estimate.ts'

const entry = (overrides: Partial<FoodTableEntry>): FoodTableEntry => ({
  id: 'sgfoodid-F00000001',
  nameEn: 'Chicken rice, roasted',
  nameZh: '烧鸡饭',
  aliases: [],
  searchNames: [],
  plain: false,
  proteinPer100G: 8,
  kcalPer100G: 180,
  servingG: 350,
  servingLabel: null,
  source: 'sgfoodid',
  ...overrides,
})

const chickenRice = entry({})
const egg = entry({
  id: 'myfcd-1',
  nameEn: 'Egg, chicken, boiled',
  proteinPer100G: 12.5,
  kcalPer100G: 155,
})
const table = new Map([chickenRice, egg].map((e) => [e.id, e]))

const item = (overrides: Partial<VisionItem>): VisionItem => ({
  seen: 'roast chicken rice',
  entryId: chickenRice.id,
  grams: 350,
  confidence: 'high',
  alternativeIds: [],
  proteinPer100G: null,
  kcalPer100G: null,
  ...overrides,
})

const reply = (...items: VisionItem[]): VisionReply => ({
  dishName: 'Chicken rice',
  photoIssue: null,
  items,
})

describe('resolveEstimate', () => {
  it('computes protein and energy from the table entry and the grams', () => {
    const [rice, boiledEgg] = resolveEstimate(
      reply(item({}), item({ seen: 'egg', entryId: egg.id, grams: 50 })),
      table,
    )
    expect(rice).toMatchObject({
      name: 'Chicken rice, roasted',
      entryId: chickenRice.id,
      grams: 350,
      proteinG: 28,
      kcal: 630,
      nutrients: 'table',
    })
    expect(boiledEgg).toMatchObject({ proteinG: 6.25, kcal: 77.5, nutrients: 'table' })
  })

  it('ignores figures the model gave for an item that has an entry', () => {
    const [rice] = resolveEstimate(reply(item({ proteinPer100G: 30, kcalPer100G: 500 })), table)
    expect(rice).toMatchObject({ proteinG: 28, kcal: 630, nutrients: 'table' })
  })

  it("uses the model's own figures, tagged, when no entry fits", () => {
    const [sambal] = resolveEstimate(
      reply(
        item({
          seen: 'sambal squid',
          entryId: null,
          grams: 80,
          proteinPer100G: 15,
          kcalPer100G: 140,
        }),
      ),
      table,
    )
    expect(sambal).toMatchObject({
      name: 'sambal squid',
      entryId: null,
      proteinG: 12,
      kcal: 112,
      nutrients: 'model',
    })
  })

  it("counts a packaged food from its label's serving, tagged as the label", () => {
    // A 7-Eleven onigiri: 116 g serving, 193 kcal, 5.2 g protein on the label.
    const label = { servingG: 116, proteinG: 5.2, kcal: 193 }
    const [onigiri] = resolveEstimate(
      reply(item({ seen: 'Onigiri Ayam Teriyaki', entryId: null, grams: 116, label })),
      table,
    )
    expect(onigiri).toMatchObject({
      name: 'Onigiri Ayam Teriyaki',
      entryId: null,
      nutrients: 'label',
    })
    expect(onigiri?.proteinG).toBeCloseTo(5.2, 6)
    expect(onigiri?.kcal).toBeCloseTo(193, 6)
    const [twoPacks] = resolveEstimate(reply(item({ entryId: null, grams: 232, label })), table)
    expect(twoPacks?.kcal).toBeCloseTo(386, 6)
  })

  it('keeps only known alternatives, without the chosen entry or repeats', () => {
    const [rice] = resolveEstimate(
      reply(item({ alternativeIds: [egg.id, 'usda-999', chickenRice.id, egg.id] })),
      table,
    )
    expect(rice?.alternativeIds).toEqual([egg.id])
  })

  it("keeps the model's item unchanged for storage", () => {
    const raw = item({ alternativeIds: ['usda-999'] })
    expect(resolveEstimate(reply(raw), table)[0]?.raw).toEqual(raw)
  })

  it('returns no items when no food was recognised', () => {
    expect(resolveEstimate({ items: [] }, table)).toEqual([])
  })
})

describe('visionReplyIssues', () => {
  const has = (id: string) => table.has(id)

  it('accepts known entries and items with their own figures', () => {
    const ok = reply(item({}), item({ entryId: null, proteinPer100G: 10, kcalPer100G: 100 }))
    expect(visionReplyIssues(ok, has)).toEqual([])
  })

  it('names an unknown entry id and an item without an entry or figures', () => {
    const bad = reply(item({ entryId: 'sgfoodid-F99999999' }), item({ entryId: null }))
    const issues = visionReplyIssues(bad, has)
    expect(issues.map((issue) => issue.path)).toEqual([
      ['items', 0, 'entryId'],
      ['items', 1],
    ])
    expect(issues[0]?.message).toContain('not a food table id')
    expect(issues[1]?.message).toContain('needs proteinPer100G')
  })

  it('accepts a labelled item without figures and names one that also has an entry', () => {
    const label = { servingG: 116, proteinG: 5.2, kcal: 193 }
    expect(visionReplyIssues(reply(item({ entryId: null, label })), has)).toEqual([])
    const issues = visionReplyIssues(reply(item({ label })), has)
    expect(issues.map((issue) => issue.path)).toEqual([['items', 0, 'entryId']])
    expect(issues[0]?.message).toContain('takes no entry')
  })
})

describe('withFoodEdits', () => {
  const edit = (overrides: Partial<Food>): Food => ({
    id: '019a0000-0000-7000-8000-000000000001',
    userId: null,
    createdAt: '2026-11-23T10:00:00.000Z',
    updatedAt: '2026-11-23T10:00:00.000Z',
    deletedAt: null,
    tableId: chickenRice.id,
    name: 'My chicken rice',
    proteinPer100G: 10,
    kcalPer100G: 160,
    servings: [{ label: null, grams: 400 }],
    ...overrides,
  })

  it("counts an edited entry with the user's name and figures", () => {
    const entries = withFoodEdits(table, [edit({})])
    const [rice] = resolveEstimate(reply(item({})), entries)
    expect(rice).toMatchObject({ name: 'My chicken rice', proteinG: 35, kcal: 560 })
    expect(entries.get(egg.id)).toBe(egg)
  })

  it('uses the latest edit and ignores deleted edits and own foods', () => {
    const entries = withFoodEdits(table, [
      edit({ proteinPer100G: 9 }),
      edit({
        id: '019a0000-0000-7000-8000-000000000002',
        updatedAt: '2026-11-23T11:00:00.000Z',
        proteinPer100G: 12,
      }),
      edit({
        id: '019a0000-0000-7000-8000-000000000003',
        tableId: egg.id,
        deletedAt: '2026-11-23T11:00:00.000Z',
      }),
      edit({ id: '019a0000-0000-7000-8000-000000000004', tableId: null }),
    ])
    expect(entries.get(chickenRice.id)?.proteinPer100G).toBe(12)
    expect(entries.get(egg.id)).toBe(egg)
  })

  it('returns the table itself when the user has no edits', () => {
    expect(withFoodEdits(table, [])).toBe(table)
  })
})

describe('oilSauceKcal', () => {
  const meal = [{ grams: 300 }, { grams: 50 }]

  it('adds nothing for the usual oil, which the figures already hold', () => {
    expect(oilSauceKcal(meal, 'usual')).toBe(0)
  })

  it('adds or takes away oil worth 3% of the meal weight at 9 kcal/g', () => {
    expect(oilSauceKcal(meal, 'more')).toBeCloseTo(94.5)
    expect(oilSauceKcal(meal, 'less')).toBeCloseTo(-94.5)
  })
})

describe('spreadKcal', () => {
  it('spreads the energy over the items in proportion to their energy', () => {
    const items = [{ kcal: 600 }, { kcal: 200 }]
    expect(spreadKcal(items, 80).map((item) => item.kcal)).toEqual([660, 220])
  })

  it('never takes an item below zero', () => {
    expect(spreadKcal([{ kcal: 50 }], -80)).toEqual([{ kcal: 0 }])
  })

  it('leaves items without energy as they are', () => {
    expect(spreadKcal([{ kcal: 0 }], 80)).toEqual([{ kcal: 0 }])
  })
})

describe('portionGrams', () => {
  it('sizes a portion from the typical serving', () => {
    expect(portionGrams(350, 'small')).toBe(245)
    expect(portionGrams(350, 'regular')).toBe(350)
    expect(portionGrams(350, 'large')).toBe(490)
  })
})
