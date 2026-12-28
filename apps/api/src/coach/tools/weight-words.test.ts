import { addDays, type KnownFacts, type LearnedFact } from '@gainframe/shared'
import { AWKWARD_TODAY } from '@gainframe/shared/awkward-log'
import { describe, expect, it } from 'vitest'

import { learnedFactsView } from './learned-facts.ts'
import { weightView } from './weight.ts'

// The app has its own words for a weight that moves the wrong way (M4-27); the
// coach's tools keep the ones their prompt was evaluated with.
describe('a weight that moves against the phase', () => {
  const moving = (kgPerDay: number) =>
    Array.from({ length: 21 }, (_, day) => ({
      localDate: addDays(AWKWARD_TODAY, day),
      weightKg: 64 + day * kgPerDay,
    }))

  it('is too slow for the coach, with the signed rate beside it', () => {
    expect(weightView({ days: moving(-0.04), weeks: 1, phase: 'bulk' }).weeklyRate).toEqual({
      kgPerWeek: -0.28,
      pctPerWeek: -0.44,
      status: 'tooSlow',
    })
    expect(weightView({ days: moving(0.04), weeks: 1, phase: 'cut' }).weeklyRate).toMatchObject({
      status: 'tooSlow',
    })
  })

  it('is a small gain in the learned facts', () => {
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
      value: { verdict: 'smallGain', weightKg: -2 },
    })
  })
})
