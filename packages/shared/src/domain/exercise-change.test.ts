import { describe, expect, it } from 'vitest'

import { takesSetsOf } from './exercise-change.ts'

const barbell = { id: 'barbell', equipment: 'barbell' } as const
const machine = { id: 'machine', equipment: 'machine', logType: 'weight_reps' } as const
const pullUp = { id: 'pull-up', equipment: 'bodyweight' } as const
const plank = { id: 'plank', equipment: 'bodyweight', logType: 'duration' } as const
const carry = { id: 'carry', equipment: 'dumbbell', logType: 'duration' } as const
const run = { id: 'run', equipment: 'bodyweight', logType: 'cardio' } as const
const treadmill = { id: 'treadmill', equipment: 'machine', logType: 'cardio' } as const

describe('takesSetsOf', () => {
  it('takes the sets of another exercise logged the same way, not its own', () => {
    expect(takesSetsOf(machine, barbell)).toBe(true)
    expect(takesSetsOf(barbell, barbell)).toBe(false)
    expect(takesSetsOf(plank, pullUp)).toBe(false)
    expect(takesSetsOf(run, plank)).toBe(false)
  })

  it('refuses a change between added load and a whole weight', () => {
    expect(takesSetsOf(pullUp, barbell)).toBe(false)
    expect(takesSetsOf(barbell, pullUp)).toBe(false)
    expect(takesSetsOf(carry, plank)).toBe(false)
  })

  it('lets cardio change between a machine and none, since it stores no weight', () => {
    expect(takesSetsOf(run, treadmill)).toBe(true)
  })
})
