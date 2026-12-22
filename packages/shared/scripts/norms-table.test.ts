import { describe, expect, it } from 'vitest'

import { cellOf, entryReader, mergeSmallBands, weightBandIndex, type Band } from './norms-table.ts'

const header =
  'Name,Sex,Equipment,Age,BodyweightKg,Best3SquatKg,Best3BenchKg,Best3DeadliftKg,Place,Tested,Sanctioned,Division,Federation'

describe('entryReader', () => {
  const read = entryReader(header)

  it('reads a raw, tested entry', () => {
    expect(read('A Lifter #2,M,Raw,24,70.5,150,-100,,3,Yes,Yes,Open,IPF')).toEqual({
      name: 'A Lifter #2',
      sex: 'male',
      age: 24,
      bodyWeightKg: 70.5,
      bestKg: { squat: 150, bench: -100, deadlift: 0 },
    })
  })

  it('reads an age known by birth year as the age reached that year', () => {
    expect(read('A,F,Raw,17.5,60,100,50,120,1,Yes,Yes,Open,IPF')?.age).toBe(18)
  })

  it.each([
    ['equipped', 'A,M,Wraps,24,70,150,100,200,1,Yes,Yes,Open,IPF'],
    ['untested', 'A,M,Raw,24,70,150,100,200,1,,Yes,Open,IPF'],
    ['unsanctioned', 'A,M,Raw,24,70,150,100,200,1,Yes,No,Open,IPF'],
    ['disqualified', 'A,M,Raw,24,70,150,100,200,DD,Yes,Yes,Open,IPF'],
    ['without an age', 'A,M,Raw,,70,150,100,200,1,Yes,Yes,Open,IPF'],
    ['without a body weight', 'A,M,Raw,24,,150,100,200,1,Yes,Yes,Open,IPF'],
    ['from para powerlifting', 'A,M,Raw,24,50,,130,,1,Yes,Yes,Open,WPPO'],
    ['in an adapted division', 'A,M,Raw,24,50,,130,,1,Yes,Yes,Paralympics,FPR'],
    ['in the Mx category', 'A,Mx,Raw,24,70,150,100,200,1,Yes,Yes,Open,IPF'],
  ])('leaves out an entry %s', (_, line) => {
    expect(read(line)).toBeNull()
  })

  it('rejects a snapshot whose columns changed', () => {
    expect(() => entryReader('Name,Sex')).toThrow('Equipment')
  })
})

describe('weightBandIndex', () => {
  it('puts an edge in the lighter band and anything above the last edge in the open one', () => {
    const edges = [53, 59]
    expect([53, 53.1, 59, 59.1].map((kg) => weightBandIndex(edges, kg))).toEqual([0, 1, 1, 2])
  })
})

describe('mergeSmallBands', () => {
  const band = (toKg: number | null, best: Record<string, number>): Band => ({
    toKg,
    best: new Map(Object.entries(best)),
  })

  it('joins a small band to its smaller neighbour, counting a lifter in both once', () => {
    const merged = mergeSmallBands(
      [band(59, { a: 1, b: 1, c: 1 }), band(66, { d: 1.2 }), band(null, { d: 1.5, e: 1 })],
      2,
    )
    expect(merged).toEqual([band(59, { a: 1, b: 1, c: 1 }), band(null, { d: 1.5, e: 1 })])
  })

  it('joins the first and the last band inwards', () => {
    const merged = mergeSmallBands(
      [band(59, { a: 1 }), band(66, { b: 1, c: 1 }), band(null, { d: 1 })],
      2,
    )
    expect(merged.map(({ toKg, best }) => [toKg, best.size])).toEqual([[null, 4]])
  })

  it('gives no band when all of them together are too few', () => {
    expect(mergeSmallBands([band(59, { a: 1 }), band(null, { b: 1 })], 3)).toEqual([])
  })
})

describe('cellOf', () => {
  it('interpolates the percentiles between ranks, in hundredths of body weight', () => {
    const best = new Map([1, 1.2, 1.4, 1.6, 1.8].map((times, index) => [String(index), times]))
    expect(cellOf({ toKg: 74, best })).toEqual({
      toKg: 74,
      lifters: 5,
      pct: [104, 108, 116, 124, 132, 140, 148, 156, 164, 172, 176],
    })
  })
})
