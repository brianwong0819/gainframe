import { type AdminAccount, type AdminOverview, localDateSchema } from '@gainframe/shared'
import { describe, expect, it } from 'vitest'

import { daysSinceUse, formatCost, formatMb, percentOf, spaceOf, trafficVerdict } from './figures'

const account: AdminAccount = {
  id: '11111111-2222-3333-4444-555555555555',
  email: 'wei@example.com',
  joinedAt: '2026-11-23T02:00:00.000Z',
  lastSeenAt: null,
  storedBytes: 0,
  limitMb: 50,
  backupPaused: false,
  aiAllowed: false,
  aiRequestedAt: null,
  ai: { calls: 0, costMicroUsd: 0 },
}

describe('figures', () => {
  it('writes megabytes with a decimal below ten only', () => {
    expect([0, 3_240_000, 42_400_000].map((bytes) => formatMb(bytes, 'zh'))).toEqual([
      '0',
      '3.2',
      '42',
    ])
  })

  it('never writes a small cost as nothing', () => {
    expect([0, 900, 5_000, 1_324_000].map((cost) => formatCost(cost, 'en'))).toEqual([
      '0.00',
      '<0.01',
      '0.01',
      '1.32',
    ])
  })

  it('calls a space nearly full from 80% of its limit, and full at it', () => {
    const space = (storedBytes: number, limitMb = 50) =>
      spaceOf({ ...account, storedBytes, limitMb })
    expect(space(39_999_999)).toBe('fine')
    expect(space(40_000_000)).toBe('near')
    expect(space(50_000_000)).toBe('full')
    expect(space(0, 0)).toBe('full')
  })

  it('keeps a share between nothing and all, also of a limit of 0', () => {
    expect([percentOf(25, 50), percentOf(60, 50), percentOf(0, 0)]).toEqual([50, 100, 100])
  })
})

describe('daysSinceUse', () => {
  // 00:30 on Dec 29 in Malaysia.
  const asOf = '2026-12-28T16:30:00.000Z'
  const since = (lastSeenAt: string | null) => daysSinceUse({ ...account, lastSeenAt }, asOf)

  it('counts days as the owner lives them, not as UTC does', () => {
    expect(since('2026-12-28T16:05:00.000Z')).toBe(0)
    expect(since('2026-12-28T15:55:00.000Z')).toBe(1)
    expect(since('2026-12-16T04:00:00.000Z')).toBe(13)
  })

  it('has none for an account with no use recorded', () => {
    expect(since(null)).toBeNull()
  })
})

describe('trafficVerdict', () => {
  const days = (errors: number[]): AdminOverview['days'] =>
    errors.map((count) => ({
      date: localDateSchema.parse('2026-12-28'),
      requests: 10,
      errors: count,
    }))

  it('says that every day went well only for today, and only if it is so', () => {
    expect(trafficVerdict(days([0, 0]), 1)).toBe('allClear')
    expect(trafficVerdict(days([0, 0]), 0)).toBe('clear')
    expect(trafficVerdict(days([2, 0]), 1)).toBe('clear')
    expect(trafficVerdict(days([2, 0]), 0)).toBe('errors')
  })
})
