import { describe, expect, it } from 'vitest'

import { keepTogether } from './keep-together'

const shown = (text: string) => keepTogether(text).replaceAll('\u00a0', '_')

describe('keepTogether', () => {
  it('ties a figure to its unit', () => {
    expect(shown('since Nov 4 +4.2 kg')).toBe('since Nov_4 +4.2_kg')
    expect(shown('最近 4 周，12 组')).toBe('最近 4_周，12_组')
    expect(shown('380 g · 20 g protein')).toBe('380_g_· 20_g_protein')
  })

  it('leaves a word that only starts like a unit', () => {
    expect(shown('3 goals, 4 hard sets')).toBe('3 goals, 4 hard sets')
  })

  it('lets a line end with a separator, not start with it', () => {
    expect(shown('chest · barbell')).toBe('chest_· barbell')
  })
})
