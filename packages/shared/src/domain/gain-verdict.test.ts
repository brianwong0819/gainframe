import { describe, expect, it } from 'vitest'

import {
  type BodyMeasurement,
  bodyMeasurementSchema,
  type BodySite,
} from '../schemas/body-measurement.ts'
import { localDateSchema } from '../schemas/row.ts'
import { daysBetween } from './body-weight.ts'
import { gainVerdict } from './gain-verdict.ts'
import { addDays } from './nutrition.ts'

const today = localDateSchema.parse('2026-12-20')
const FIRST = 56

let nextId = 0
function measuredDay(
  daysAgo: number,
  valuesCm: Partial<Record<BodySite, number>>,
): BodyMeasurement[] {
  const localDate = addDays(today, -daysAgo)
  const instant = `${localDate}T00:00:00.000Z`
  return Object.entries(valuesCm).map(([site, valueCm]) => {
    nextId += 1
    return bodyMeasurementSchema.parse({
      id: `019b0000-0000-7000-8000-${String(nextId).padStart(12, '0')}`,
      userId: null,
      createdAt: instant,
      updatedAt: instant,
      deletedAt: null,
      measuredAt: instant,
      localDate,
      site,
      valueCm,
    })
  })
}

// Flat around the first measuring day, then `gainKg` heavier: the averages
// around the two days differ by exactly the gain.
const weighed = (gainKg: number) =>
  Array.from({ length: FIRST + 4 }, (_, index) => addDays(today, index - FIRST - 3)).map(
    (localDate) => ({
      localDate,
      weightKg: daysBetween(localDate, today) > FIRST / 2 ? 60 : 60 + gainKg,
    }),
  )

const START = { waist: 75, leftArm: 30, rightArm: 30.4, chest: 90 }

// Measured `FIRST` days ago and today, with these changes in between.
function read(
  gainKg: number,
  change: { waist: number; leftArm?: number; rightArm?: number; chest?: number },
) {
  const { waist, leftArm = 0, rightArm = 0, chest = 0 } = change
  return gainVerdict({
    today,
    weights: weighed(gainKg),
    measurements: [
      ...measuredDay(FIRST, START),
      ...measuredDay(0, {
        waist: START.waist + waist,
        leftArm: START.leftArm + leftArm,
        rightArm: START.rightArm + rightArm,
        chest: START.chest + chest,
      }),
    ],
  })
}

describe('gainVerdict', () => {
  it('says muscle when the arms grew and the waist far less than without training', () => {
    expect(read(3, { waist: 1, leftArm: 0.8, rightArm: 1, chest: 1.5 })).toEqual({
      status: 'known',
      uses: ['weightVerdict'],
      basis: {
        unit: 'measureDays',
        count: 2,
        from: addDays(today, -FIRST),
        to: today,
      },
      value: {
        verdict: 'muscle',
        weightKg: 3,
        waistCm: 1,
        armCm: 0.9,
        chestCm: 1.5,
        untrainedWaistCm: 3.3,
      },
      action: null,
    })
  })

  it('says the waist grew when it gained about what it does without training', () => {
    // The gain of the sedentary men in Bouchard et al. 1990, over the arms' growth.
    expect(read(8.1, { waist: 9, leftArm: 2, rightArm: 2 })).toMatchObject({
      value: { verdict: 'waist' },
    })
    expect(read(2, { waist: 1.8 })).toMatchObject({ value: { verdict: 'waist' } })
  })

  it('stays unclear between the two, and when nothing grew past the tape error', () => {
    expect(read(3, { waist: 2, leftArm: 1, rightArm: 1 })).toMatchObject({
      value: { verdict: 'unclear' },
    })
    expect(read(3, { waist: 0, leftArm: 0.4, rightArm: 0.4, chest: 0.9 })).toMatchObject({
      value: { verdict: 'unclear' },
    })
  })

  it('does not judge a small gain', () => {
    for (const gainKg of [1.4, 0, -0.4]) {
      expect(read(gainKg, { waist: 0, leftArm: 1, rightArm: 1 })).toMatchObject({
        value: { verdict: 'smallGain' },
      })
    }
    expect(read(1.5, { waist: 0, leftArm: 1, rightArm: 1 })).toMatchObject({
      value: { verdict: 'muscle' },
    })
  })

  it('says the weight fell, whatever the tape says', () => {
    for (const lossKg of [0.5, 2]) {
      expect(read(-lossKg, { waist: -1, leftArm: 1, rightArm: 1 })).toMatchObject({
        value: { verdict: 'loss', weightKg: -lossKg },
      })
    }
  })

  it('reads the chest alone, and leaves out an arm measured only once', () => {
    const fact = gainVerdict({
      today,
      weights: weighed(3),
      measurements: [
        ...measuredDay(FIRST, { waist: 75, chest: 90 }),
        ...measuredDay(0, { waist: 75.5, chest: 91.5, leftArm: 31 }),
      ],
    })
    expect(fact).toMatchObject({ value: { verdict: 'muscle', armCm: null, chestCm: 1.5 } })
  })

  it('keeps the verdict when a newer day measured another place', () => {
    const fact = gainVerdict({
      today,
      weights: weighed(3),
      measurements: [
        ...measuredDay(FIRST, { waist: 75, leftArm: 30 }),
        ...measuredDay(7, { waist: 75.5, leftArm: 31 }),
        ...measuredDay(0, { waist: 75.5, chest: 90 }),
      ],
    })
    expect(fact).toMatchObject({
      basis: { count: 2, to: addDays(today, -7) },
      value: { verdict: 'muscle', armCm: 1, chestCm: null },
    })
  })

  it('asks for measuring days while none counts', () => {
    const needs = { unit: 'measureDays', have: 0, need: 2 }
    const measurements = [...measuredDay(FIRST, START), ...measuredDay(0, START)]
    expect(gainVerdict({ today, weights: [], measurements })).toMatchObject({ needs })
    const waistOnly = measurements.filter(({ site }) => site === 'waist')
    expect(gainVerdict({ today, weights: weighed(3), measurements: waistOnly })).toMatchObject({
      needs,
    })
  })

  it('leaves out a measuring day with a single weigh-in near it', () => {
    const measurements = [...measuredDay(FIRST, START), ...measuredDay(0, START)]
    const weights = weighed(3).filter(
      ({ localDate }) => localDate === today || daysBetween(localDate, today) > 7,
    )
    expect(gainVerdict({ today, weights, measurements })).toMatchObject({
      needs: { unit: 'measureDays', have: 1, need: 2 },
    })
  })

  it('counts the weeks since the first measuring day, then asks to measure again', () => {
    const once = (daysAgo: number) =>
      gainVerdict({ today, weights: weighed(3), measurements: measuredDay(daysAgo, START) })
    expect(once(20)).toMatchObject({ needs: { unit: 'measureWeeks', have: 2, need: 4 } })
    expect(once(28)).toMatchObject({ needs: { unit: 'measureDays', have: 1, need: 2 } })
  })

  it('needs four weeks between the two days, and forgets days past twelve weeks', () => {
    const pair = (from: number, to: number) =>
      gainVerdict({
        today,
        weights: weighed(3),
        measurements: [...measuredDay(from, START), ...measuredDay(to, START)],
      }).status
    expect(pair(28, 0)).toBe('known')
    expect(pair(27, 0)).toBe('learning')
    expect(pair(90, 0)).toBe('learning')
  })
})
