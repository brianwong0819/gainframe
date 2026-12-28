import {
  addDays,
  type KnownFacts,
  type LearnedFact,
  localDateSchema,
  type WeightGoal,
  weightGoalProgress,
} from '@gainframe/shared'
import { AWKWARD_TODAY } from '@gainframe/shared/awkward-log'
import { describe, expect, it } from 'vitest'

import { learnedFactsView } from './learned-facts.ts'
import { weightView } from './weight.ts'

const TODAY = localDateSchema.parse('2026-12-02')

// A weigh-in on each of the 28 days to `last`.
const moving = (kgPerDay: number, last = TODAY) =>
  Array.from({ length: 28 }, (_, index) => ({
    localDate: addDays(last, index - 27),
    weightKg: 64 + index * kgPerDay,
  }))
const view = (days: ReturnType<typeof moving>, more: { phase?: 'cut'; goal?: WeightGoal } = {}) =>
  weightView({ days, weeks: 1, phase: 'bulk', goal: null, today: TODAY, ...more })

// The coach reads the words the weight page uses (M4-27).
describe('a weight that moves against the phase', () => {
  it('goes the wrong way for the coach too', () => {
    expect(view(moving(-0.04)).weeklyRate).toEqual({
      kgPerWeek: -0.28,
      pctPerWeek: -0.44,
      status: 'losing',
    })
    expect(view(moving(0.04), { phase: 'cut' }).weeklyRate).toMatchObject({ status: 'gaining' })
  })

  it('is a loss in the learned facts', () => {
    const learning: LearnedFact<never> = {
      status: 'learning',
      uses: [],
      needs: { unit: 'weeks', have: 0, need: 4 },
    }
    const facts: KnownFacts = {
      body: {
        maintenance: learning,
        gain: {
          status: 'known',
          uses: [],
          basis: {
            unit: 'measureDays',
            count: 2,
            from: addDays(AWKWARD_TODAY, -30),
            to: AWKWARD_TODAY,
          },
          value: {
            verdict: 'loss',
            weightKg: -2,
            waistCm: -1,
            armCm: null,
            chestCm: null,
            untrainedWaistCm: -2.2,
          },
          action: null,
        },
      },
      training: { days: learning, start: learning, rest: learning, pace: learning },
      food: { weekendProtein: learning, breakfast: learning },
    }
    expect(learnedFactsView(facts, new Map()).weightGain).toMatchObject({
      value: { verdict: 'loss', weightKg: -2 },
    })
  })
})

describe('the goal weight', () => {
  const at = '2026-11-01T00:00:00.000Z'
  const goal = (goalKg: number): WeightGoal => ({
    id: '019a3d2e-0000-7000-8000-000000000001',
    userId: null,
    createdAt: at,
    updatedAt: at,
    deletedAt: null,
    goalKg,
    startKg: 64,
  })

  it('has what is left and the month of the weight page', () => {
    const days = moving(0.04)
    const progress = weightGoalProgress(goal(66), days, TODAY)
    if (progress?.kind !== 'left' || progress.arrival.kind !== 'month') throw new Error('no month')
    expect(view(days, { goal: goal(66) }).goal).toEqual({
      goalKg: 66,
      progress: 'left',
      leftKg: progress.leftKg,
      arrival: progress.arrival.month.slice(0, 7),
    })
  })

  it('says why no month can be named', () => {
    expect(view(moving(-0.04), { goal: goal(66) }).goal).toMatchObject({ arrival: 'notCloser' })
    expect(view(moving(0.04), { goal: goal(65) }).goal).toEqual({
      goalKg: 65,
      progress: 'reached',
    })
    expect(view([], { goal: goal(66) }).goal).toEqual({ goalKg: 66, progress: null })
  })
})

describe('an old last weigh-in', () => {
  it('gives no rate, as on the weight page', () => {
    expect(view(moving(0.04, addDays(TODAY, -7)))).toMatchObject({
      weighInOverdue: false,
      weeklyRate: { status: 'onTarget' },
    })
    expect(view(moving(0.04, addDays(TODAY, -8)))).toMatchObject({
      weighInOverdue: true,
      weeklyRate: null,
    })
  })
})
