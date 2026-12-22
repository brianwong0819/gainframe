import { describe, expect, it } from 'vitest'

import { domainConfig } from './config.ts'
import { strengthNorms } from './strength-norms.ts'

describe('strengthNorms', () => {
  const groups = Object.entries(strengthNorms.cells).flatMap(([sex, lifts]) =>
    Object.entries(lifts).flatMap(([lift, ages]) =>
      ages.map((age) => ({ label: `${sex} ${lift} ${String(age.from)}`, ...age })),
    ),
  )

  it.each(groups)('$label: bands rise to an open one, each large enough', ({ bands }) => {
    const edges = bands.map(({ toKg }) => toKg ?? Infinity)
    expect(edges.at(-1)).toBe(Infinity)
    expect(edges).toEqual([...new Set(edges)].sort((a, b) => a - b))
    for (const { lifters, pct } of bands) {
      expect(lifters).toBeGreaterThanOrEqual(domainConfig.strengthNormsMinCell)
      expect(pct).toHaveLength(strengthNorms.percentiles.length)
      expect(pct).toEqual([...new Set(pct)].sort((a, b) => a - b))
    }
  })

  it('covers every age from 14 to 75 for both sexes and the three lifts', () => {
    expect(groups).toHaveLength(2 * 3 * 6)
  })
})
