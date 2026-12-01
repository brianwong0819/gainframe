import { describe, expect, it } from 'vitest'

import { latestWeightSteps, nextStepChoice, NO_CUSTOM_STEPS, weightStepFor } from './weight-step.ts'

const row = (
  equipment: 'dumbbell' | 'barbell',
  weightUnit: 'kg' | 'lb',
  step: number,
  updatedAt: string,
  deletedAt: string | null = null,
) => ({ equipment, weightUnit, step, updatedAt, deletedAt })

describe('weightStepFor', () => {
  it('uses the configured default without a setting', () => {
    expect(weightStepFor('dumbbell', 'kg')).toBe(2)
    expect(weightStepFor('dumbbell', 'lb', NO_CUSTOM_STEPS)).toBe(5)
    expect(weightStepFor('barbell', 'kg')).toBe(2.5)
  })

  it("uses the user's step for that equipment and unit only", () => {
    const custom = { kg: { dumbbell: 2.5 }, lb: {} }
    expect(weightStepFor('dumbbell', 'kg', custom)).toBe(2.5)
    expect(weightStepFor('dumbbell', 'lb', custom)).toBe(5)
    expect(weightStepFor('machine', 'kg', custom)).toBe(2.5)
  })
})

describe('latestWeightSteps', () => {
  it('keeps the most recently updated live row per equipment and unit', () => {
    const steps = latestWeightSteps([
      row('dumbbell', 'kg', 2.5, '2026-12-01T10:00:00.000Z'),
      row('dumbbell', 'kg', 1, '2026-12-01T09:00:00.000Z'),
      row('dumbbell', 'lb', 2.5, '2026-12-01T08:00:00.000Z'),
      row('barbell', 'kg', 5, '2026-12-01T11:00:00.000Z', '2026-12-01T11:00:00.000Z'),
    ])
    expect(steps).toEqual({ kg: { dumbbell: 2.5 }, lb: { dumbbell: 2.5 } })
  })

  it('is empty without rows', () => {
    expect(latestWeightSteps([])).toEqual(NO_CUSTOM_STEPS)
  })
})

describe('nextStepChoice', () => {
  it('moves along the ladder of common steps', () => {
    expect(nextStepChoice(2, 'kg', 1)).toBe(2.5)
    expect(nextStepChoice(2.5, 'kg', -1)).toBe(2)
    expect(nextStepChoice(5, 'lb', 1)).toBe(10)
  })

  it('moves a typed value to the nearer rung in that direction', () => {
    expect(nextStepChoice(3, 'kg', 1)).toBe(4)
    expect(nextStepChoice(3, 'kg', -1)).toBe(2.5)
  })

  it('stays put at either end', () => {
    expect(nextStepChoice(5, 'kg', 1)).toBe(5)
    expect(nextStepChoice(0.5, 'kg', -1)).toBe(0.5)
    expect(nextStepChoice(10, 'lb', 1)).toBe(10)
  })
})
