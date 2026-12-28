import { describe, expect, it } from 'vitest'

import { trafficDays } from './traffic.ts'

describe('trafficDays', () => {
  // 07:30 on 29 December in Malaysia, still the 28th in UTC.
  const now = new Date('2026-12-28T23:30:00.000Z')
  const hour = (at: string, count: number) => ({ at: new Date(at), count })

  it("sums the hours into the owner's days, oldest first, with today last", () => {
    const days = trafficDays(
      {
        requests: [
          hour('2026-12-28T15:00:00.000Z', 5),
          hour('2026-12-28T16:00:00.000Z', 7),
          hour('2026-12-28T16:00:00.000Z', 1),
          hour('2026-12-15T16:00:00.000Z', 3),
        ],
        errors: [hour('2026-12-28T15:00:00.000Z', 2)],
      },
      now,
    )
    expect(days).toHaveLength(14)
    expect(days[0]).toEqual({ date: '2026-12-16', requests: 3, errors: 0 })
    expect(days[1]).toEqual({ date: '2026-12-17', requests: 0, errors: 0 })
    expect(days.at(-2)).toEqual({ date: '2026-12-28', requests: 5, errors: 2 })
    expect(days.at(-1)).toEqual({ date: '2026-12-29', requests: 8, errors: 0 })
  })
})
