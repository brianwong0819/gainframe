import { describe, expect, it } from 'vitest'

import { localDateSchema } from '../schemas/row.ts'
import { addDays } from './nutrition.ts'
import {
  compositionChange,
  dailyWeights,
  daysBetween,
  farFromAverage,
  rateStatus,
  targetRange,
  weeklyAverages,
  weeklyRate,
  weighInOverdue,
  weighInsNeeded,
  weightTrend,
} from './body-weight.ts'

const date = (text: string) => localDateSchema.parse(text)

function weighIn(localDate: string, weightKg: number, time = '07:00') {
  return { localDate: date(localDate), measuredAt: `${localDate}T${time}:00.000Z`, weightKg }
}

function scan(
  localDate: string,
  weightKg: number,
  bodyFatPct: number | null,
  fatMassKg: number | null,
) {
  return { ...weighIn(localDate, weightKg), bodyFatPct, fatMassKg }
}

// Fourteen mornings, 1 to 14 November: 60.0 kg in the first week and 60.3 kg
// in the second.
const twoWeeks = dailyWeights(
  Array.from({ length: 14 }, (_, index) =>
    weighIn(`2026-11-${String(index + 1).padStart(2, '0')}`, index < 7 ? 60 : 60.3),
  ),
)

describe('dailyWeights', () => {
  it('keeps the last weigh-in of each day, oldest day first', () => {
    const days = dailyWeights([
      weighIn('2026-11-02', 61),
      weighIn('2026-11-01', 60.4, '07:00'),
      weighIn('2026-11-01', 60.1, '21:00'),
    ])
    expect(days).toEqual([
      { localDate: '2026-11-01', weightKg: 60.1 },
      { localDate: '2026-11-02', weightKg: 61 },
    ])
  })
})

describe('weightTrend', () => {
  it('averages the weigh-ins of the seven days ending on each one, skipping missed days', () => {
    const trend = weightTrend(
      dailyWeights([
        weighIn('2026-11-01', 60),
        weighIn('2026-11-03', 61),
        weighIn('2026-11-07', 62),
        weighIn('2026-11-08', 63),
      ]),
    )
    expect(trend.map(({ averageKg }) => averageKg)).toEqual([60, 60.5, 61, 62])
  })

  it("gives a long log with gaps the averages of each day's own week", () => {
    const days = Array.from({ length: 730 }, (_, index) => ({
      localDate: addDays(date('2024-11-01'), index),
      weightKg: 60 + index / 200 + ((index * 37) % 11) / 10,
    })).filter((_, index) => index % 5 !== 0 && index % 90 > 12)
    const expected = days.map(({ localDate }) => {
      const week = days.filter((other) => {
        const back = daysBetween(other.localDate, localDate)
        return back >= 0 && back < 7
      })
      return week.reduce((sum, { weightKg }) => sum + weightKg, 0) / week.length
    })
    expect(weightTrend(days).map(({ averageKg }) => averageKg)).toEqual(expected)
  })
})

describe('weighInsNeeded and weeklyRate', () => {
  it('asks for seven weigh-ins and reports no rate before them', () => {
    const six = twoWeeks.slice(0, 6)
    expect(weighInsNeeded(six)).toBe(1)
    expect(weeklyRate(six)).toBeNull()
    expect(weighInsNeeded(twoWeeks)).toBe(0)
  })

  it('compares the last week with the week before', () => {
    const rate = weeklyRate(twoWeeks)
    expect(rate?.kgPerWeek).toBeCloseTo(0.3)
    expect(rate?.pctPerWeek).toBeCloseTo(0.5)
  })

  it('reports no rate when the week before has no weigh-in', () => {
    const lastWeekOnly = twoWeeks.slice(7)
    expect(weeklyRate(lastWeekOnly)).toBeNull()
  })
})

describe('weighInOverdue', () => {
  it('lets the last weigh-in speak of now for a week, and not from the eighth day', () => {
    expect(weighInOverdue(date('2026-11-14'), date('2026-11-14'))).toBe(false)
    expect(weighInOverdue(date('2026-11-14'), date('2026-11-21'))).toBe(false)
    expect(weighInOverdue(date('2026-11-14'), date('2026-11-22'))).toBe(true)
  })
})

describe('someone who weighs in once a week', () => {
  const weekly = Array.from({ length: 8 }, (_, week) => ({
    localDate: addDays(date('2026-10-04'), week * 7),
    weightKg: 60 + week * 0.2,
  }))

  it('keeps a weekly rate, also on the day the next weigh-in is due', () => {
    expect(weeklyRate(weekly)?.kgPerWeek).toBeCloseTo(0.2)
    expect(weighInOverdue(date('2026-11-22'), date('2026-11-29'))).toBe(false)
  })

  it('has readings, not averages', () => {
    expect(weightTrend(weekly).some(({ isAverage }) => isAverage)).toBe(false)
  })
})

describe('the first weigh-ins after a break', () => {
  const back = [
    ...twoWeeks,
    { localDate: date('2026-12-08'), weightKg: 60.8 },
    { localDate: date('2026-12-09'), weightKg: 61 },
    { localDate: date('2026-12-15'), weightKg: 61.2 },
  ]

  it('are a reading, then an average, and give a rate again a week later', () => {
    const first = back.slice(0, 15)
    expect(weightTrend(first).at(-1)).toMatchObject({ averageKg: 60.8, isAverage: false })
    expect(weeklyRate(first)).toBeNull()

    const second = back.slice(0, 16)
    expect(weightTrend(second).at(-1)).toMatchObject({ isAverage: true })
    expect(weeklyRate(second)).toBeNull()

    expect(weeklyRate(back)).not.toBeNull()
  })
})

describe('weeklyAverages', () => {
  it('lists seven-day spans ending on the last weigh-in, newest first', () => {
    const weeks = weeklyAverages(twoWeeks, 5)
    expect(weeks).toHaveLength(2)
    expect(weeks[0]).toMatchObject({ from: '2026-11-08', to: '2026-11-14' })
    expect(weeks[0]?.averageKg).toBeCloseTo(60.3)
    expect(weeks[0]?.changeKg).toBeCloseTo(0.3)
    expect(weeks[1]).toEqual({
      from: '2026-11-01',
      to: '2026-11-07',
      averageKg: 60,
      changeKg: null,
    })
  })

  it('stops at the count and leaves out a span without a weigh-in', () => {
    const gap = dailyWeights([
      weighIn('2026-10-20', 59),
      weighIn('2026-11-03', 60),
      weighIn('2026-11-10', 61),
    ])
    expect(weeklyAverages(gap, 1).map(({ to }) => to)).toEqual(['2026-11-10'])
    const weeks = weeklyAverages(gap, 5)
    expect(weeks.map(({ to }) => to)).toEqual(['2026-11-10', '2026-11-03', '2026-10-20'])
    // The span before 3 November has no weigh-in, so its change is unknown.
    expect(weeks.map(({ changeKg }) => changeKg)).toEqual([1, null, null])
  })

  it('is empty before the first weigh-in', () => {
    expect(weeklyAverages([], 5)).toEqual([])
  })
})

describe('rateStatus', () => {
  it('reads a gain against 0.25 to 0.5% a week, the default phase', () => {
    expect(rateStatus(0.1, null)).toBe('tooSlow')
    expect(rateStatus(0.4, 'bulk')).toBe('onTarget')
    expect(rateStatus(0.8, 'bulk')).toBe('tooFast')
  })

  it('reads a cut in its own direction', () => {
    expect(rateStatus(-0.2, 'cut')).toBe('tooSlow')
    expect(rateStatus(-0.7, 'cut')).toBe('onTarget')
    expect(rateStatus(-1.5, 'cut')).toBe('tooFast')
  })

  it('names a weight that moves against the phase, but not a steady one', () => {
    expect(rateStatus(-0.25, 'bulk')).toBe('tooSlow')
    expect(rateStatus(-0.26, 'bulk')).toBe('losing')
    expect(rateStatus(-0.43, null)).toBe('losing')
    expect(rateStatus(0.25, 'cut')).toBe('tooSlow')
    expect(rateStatus(0.26, 'cut')).toBe('gaining')
  })

  it('reads maintaining as on or off target', () => {
    expect(rateStatus(0.1, 'maintain')).toBe('onTarget')
    expect(rateStatus(0.4, 'maintain')).toBe('offTarget')
    expect(rateStatus(-0.4, 'maintain')).toBe('offTarget')
  })
})

describe('targetRange', () => {
  // One weigh-in a day for `weeks` weeks, ending on 24 December, at 64 kg.
  const steady = (weeks: number) =>
    weightTrend(
      Array.from({ length: weeks * 7 }, (_, index) => ({
        localDate: addDays(date('2026-12-24'), index - weeks * 7 + 1),
        weightKg: 64,
      })),
    )

  it.each([8, 26, 104])('covers the last four of %i weeks', (weeks) => {
    const [start, end, ...rest] = targetRange(steady(weeks), 'bulk')
    expect(rest).toEqual([])
    expect(start).toEqual({ localDate: '2026-11-26', lowKg: 64, highKg: 64 })
    expect(end?.localDate).toBe('2026-12-24')
    expect(end?.lowKg).toBeCloseTo(64.64)
    expect(end?.highKg).toBeCloseTo(65.28)
  })

  it('keeps to the same weeks after a change of phase', () => {
    const [start, end] = targetRange(steady(104), 'cut')
    expect(start?.localDate).toBe('2026-11-26')
    expect(end?.lowKg).toBeCloseTo(61.44)
    expect(end?.highKg).toBeCloseTo(62.72)
  })

  it('starts at the first weigh-in of a shorter log or after a gap', () => {
    const range = targetRange(steady(2), 'bulk')
    expect(range[0]?.localDate).toBe('2026-12-11')
    expect(range[1]?.lowKg).toBeCloseTo(64 * (1 + (0.0025 * 13) / 7))
    const gap = steady(26).filter(
      ({ localDate }) => localDate < '2026-11-01' || localDate >= '2026-12-10',
    )
    expect(targetRange(gap, 'bulk')[0]?.localDate).toBe('2026-12-10')
  })

  it('is empty with fewer than two weigh-ins in those weeks', () => {
    expect(targetRange([], 'bulk')).toEqual([])
    expect(targetRange(steady(26).slice(-1), 'bulk')).toEqual([])
  })
})

describe('farFromAverage', () => {
  const week = Array.from({ length: 7 }, (_, index) => ({
    localDate: addDays(date('2026-12-14'), index),
    weightKg: 64,
  }))
  const on = (localDate: string, weightKg: number) => ({ localDate: date(localDate), weightKg })

  it('finds a mistyped digit either way, and lets a normal day pass', () => {
    const far = { localDate: '2026-12-20', averageKg: 64 }
    expect(farFromAverage(week, on('2026-12-21', 54))).toMatchObject(far)
    expect(farFromAverage(week, on('2026-12-21', 74))).toMatchObject(far)
    for (const weightKg of [61.6, 63.2, 66.6]) {
      expect(farFromAverage(week, on('2026-12-21', weightKg)), String(weightKg)).toBeNull()
    }
  })

  it('allows more the longer ago the nearest weigh-in is', () => {
    expect(farFromAverage(week, on('2026-12-21', 59))).not.toBeNull()
    expect(farFromAverage(week, on('2027-01-24', 59))).toBeNull()
    expect(farFromAverage(week, on('2027-01-24', 54))).not.toBeNull()
  })

  it('leaves the weight of the day itself out, so a slip can be corrected', () => {
    const slip = [...week, on('2026-12-21', 54)]
    expect(farFromAverage(slip, on('2026-12-21', 64))).toBeNull()
    expect(farFromAverage(slip, on('2026-12-21', 54))).not.toBeNull()
  })

  it('compares a day before the first weigh-in with the days after it', () => {
    expect(farFromAverage(week, on('2026-12-10', 54))?.localDate).toBe('2026-12-14')
    expect(farFromAverage(week, on('2026-12-10', 64))).toBeNull()
  })

  it('compares with the nearest day, and with nothing on a first weigh-in', () => {
    const later = [...week, on('2027-03-01', 70)]
    expect(farFromAverage(later, on('2027-02-27', 70))).toBeNull()
    expect(farFromAverage([], on('2026-12-21', 54))).toBeNull()
    expect(farFromAverage([on('2026-12-21', 54)], on('2026-12-21', 64))).toBeNull()
  })
})

describe('compositionChange', () => {
  it('compares the first and latest scans, from fat mass or body fat %', () => {
    const change = compositionChange([
      scan('2026-12-01', 62, null, 9),
      scan('2026-10-01', 60, 15, null),
      scan('2026-11-01', 61, null, null),
    ])
    expect(change?.from).toBe('2026-10-01')
    expect(change?.to).toBe('2026-12-01')
    expect(change?.weightKg).toBeCloseTo(2)
    expect(change?.fatKg).toBeCloseTo(0)
    expect(change?.leanKg).toBeCloseTo(2)
  })

  it('needs two scans; weight-only weigh-ins never count', () => {
    expect(
      compositionChange([scan('2026-10-01', 60, 15, null), scan('2026-11-01', 61, null, null)]),
    ).toBeNull()
  })
})
