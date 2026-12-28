import { describe, expect, it } from 'vitest'

import type { LocalDate } from '../schemas/row.ts'
import { localDateSchema } from '../schemas/row.ts'
import type { WeightGoal } from '../schemas/weight-goal.ts'
import { addDays } from './nutrition.ts'
import { latestWeightGoal, suggestedGoalKg, weightGoalProgress } from './weight-goal.ts'

const day = (text: string) => localDateSchema.parse(text)
const TODAY = day('2026-12-28')

// A weigh-in every `every` days for `span` days up to `last`, moving by
// `perWeek` kg a week to `endKg`.
function weights(options: {
  endKg: number
  perWeek: number
  span?: number
  every?: number
  last?: LocalDate
}) {
  const { endKg, perWeek, span = 41, every = 1, last = TODAY } = options
  return Array.from({ length: Math.floor(span / every) + 1 }, (_, n) => n * every)
    .map((back) => ({ localDate: addDays(last, -back), weightKg: endKg - (perWeek * back) / 7 }))
    .toReversed()
}

const arrival = (
  goal: { goalKg: number; startKg: number },
  options: Parameters<typeof weights>[0],
  today = TODAY,
) => {
  const progress = weightGoalProgress(goal, weights(options), today)
  return progress?.kind === 'left' ? progress.arrival : progress
}

const gain = { goalKg: 70, startKg: 62 }

describe('weightGoalProgress', () => {
  it('names the month the goal is reached at the pace of the last four weeks', () => {
    // The 7-day average lags the last weigh-in by three days of gain: 63.97 kg,
    // so 6.03 kg at 0.3 kg a week is 141 days.
    expect(weightGoalProgress(gain, weights({ endKg: 64.1, perWeek: 0.3 }), TODAY)).toEqual({
      kind: 'left',
      leftKg: 6,
      arrival: { kind: 'month', month: '2027-05-01' },
    })
  })

  it('reads four weeks, not the last one', () => {
    const steady = weights({ endKg: 64, perWeek: 0.3 })
    // A salty weekend: the last two mornings are up by a kilogram. The slope
    // rises to 0.4 kg a week; the change from the week before would be 0.59 and
    // promise early March.
    const salty = steady.map((point, index) =>
      index >= steady.length - 2 ? { ...point, weightKg: point.weightKg + 1 } : point,
    )
    const progress = weightGoalProgress(gain, salty, TODAY)
    expect(progress).toMatchObject({ arrival: { kind: 'month', month: '2027-04-01' } })
    // Weeks of an earlier cut do not slow the pace.
    const cut = weights({ endKg: 63, perWeek: -0.5, last: addDays(TODAY, -28) })
    const recent = weights({ endKg: 64, perWeek: 0.3, span: 27 })
    expect(weightGoalProgress(gain, [...cut, ...recent], TODAY)).toMatchObject({
      arrival: { kind: 'month', month: '2027-05-01' },
    })
  })

  it('counts down to a goal under the current weight', () => {
    expect(
      weightGoalProgress({ goalKg: 72, startKg: 76 }, weights({ endKg: 74, perWeek: -0.5 }), TODAY),
    ).toEqual({ kind: 'left', leftKg: 2.2, arrival: { kind: 'month', month: '2027-01-01' } })
  })

  it('says that the goal is reached, on either side of it', () => {
    const reached = { kind: 'reached' }
    const at = (endKg: number) => weights({ endKg, perWeek: 0 })
    expect(weightGoalProgress(gain, at(70), TODAY)).toEqual(reached)
    expect(weightGoalProgress(gain, at(71.5), TODAY)).toEqual(reached)
    expect(weightGoalProgress(gain, at(69.96), TODAY)).toEqual(reached)
    expect(weightGoalProgress(gain, at(69.9), TODAY)).toMatchObject({ kind: 'left', leftKg: 0.1 })
    const loss = { goalKg: 70, startKg: 74 }
    expect(weightGoalProgress(loss, at(69), TODAY)).toEqual(reached)
    expect(weightGoalProgress(loss, at(71), TODAY)).toMatchObject({ kind: 'left', leftKg: 1 })
  })

  it('names no month once the last weigh-in is more than seven days old', () => {
    const last = addDays(TODAY, -8)
    expect(arrival(gain, { endKg: 64, perWeek: 0.3, last })).toEqual({ kind: 'overdue' })
    expect(arrival(gain, { endKg: 64, perWeek: 0.3, last: addDays(TODAY, -7) })).toMatchObject({
      kind: 'month',
    })
  })

  it('needs three of the four weeks and eight weigh-ins in them', () => {
    const few = { kind: 'fewWeighIns' }
    expect(arrival(gain, { endKg: 64, perWeek: 0.3, span: 19 })).toEqual(few)
    expect(arrival(gain, { endKg: 64, perWeek: 0.3, span: 20 })).toMatchObject({ kind: 'month' })
    expect(arrival(gain, { endKg: 64, perWeek: 0.3, every: 4 })).toEqual(few)
    expect(arrival(gain, { endKg: 64, perWeek: 0.3, every: 3 })).toMatchObject({ kind: 'month' })
    expect(arrival(gain, { endKg: 64, perWeek: 0, span: 0 })).toEqual(few)
  })

  it('names no month when the weight stands still or moves away', () => {
    expect(arrival(gain, { endKg: 64, perWeek: 0 })).toEqual({ kind: 'notCloser' })
    expect(arrival(gain, { endKg: 64, perWeek: -0.2 })).toEqual({ kind: 'notCloser' })
    expect(arrival({ goalKg: 60, startKg: 66 }, { endKg: 64, perWeek: 0.2 })).toEqual({
      kind: 'notCloser',
    })
  })

  it('names no month more than a year ahead', () => {
    expect(arrival(gain, { endKg: 64, perWeek: 0.1 })).toEqual({ kind: 'tooFar' })
    expect(arrival(gain, { endKg: 64, perWeek: 0.12 })).toMatchObject({ kind: 'month' })
  })

  it('never names a month that has passed', () => {
    const today = day('2027-01-02')
    // At the pace of the last weigh-ins the goal fell on December 31.
    expect(arrival(gain, { endKg: 70, perWeek: 0.7, last: day('2026-12-28') }, today)).toEqual({
      kind: 'month',
      month: '2027-01-01',
    })
  })

  it('has nothing to say without a weigh-in', () => {
    expect(weightGoalProgress(gain, [], TODAY)).toBeNull()
  })
})

describe('suggestedGoalKg', () => {
  it('is a whole number about 5% away, in the direction of the phase', () => {
    expect(suggestedGoalKg(64.1, 'bulk')).toBe(67)
    expect(suggestedGoalKg(64.1, null)).toBe(67)
    expect(suggestedGoalKg(80, 'cut')).toBe(76)
  })
})

describe('latestWeightGoal', () => {
  const row = (goalKg: number, updatedAt: string, deletedAt: string | null = null): WeightGoal => ({
    id: '01960000-0000-7000-8000-000000000001',
    userId: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt,
    deletedAt,
    goalKg,
    startKg: 64,
  })

  it('is the live row changed last', () => {
    const removed = '2026-12-09T00:00:00.000Z'
    expect(
      latestWeightGoal([
        row(70, '2026-12-05T00:00:00.000Z'),
        row(72, '2026-12-07T00:00:00.000Z'),
        row(75, removed, removed),
      ])?.goalKg,
    ).toBe(72)
    expect(latestWeightGoal([row(75, removed, removed)])).toBeNull()
  })
})
