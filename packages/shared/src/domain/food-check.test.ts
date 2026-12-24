import { describe, expect, it } from 'vitest'

import { foodCheck, intakeCheck, proteinMet } from './food-check.ts'

const targets = { proteinG: 140, kcal: 2800 }
const day = (proteinG: number, kcal: number, meals = 3) => ({ proteinG, kcal, meals })

describe('foodCheck', () => {
  it('averages the energy of logged days against the target and counts protein days', () => {
    const check = foodCheck([day(150, 2700), day(120, 2600), day(140, 2900)], targets)
    expect(check).toMatchObject({ loggedDays: 3, proteinMetDays: 2 })
    expect(check.averageProteinG).toBeCloseTo(136.7, 1)
    expect(check.kcalVsTarget).toBeCloseTo(-66.7, 1)
  })

  it('leaves out days without a meal', () => {
    expect(foodCheck([day(0, 0, 0), day(160, 3000)], targets)).toEqual({
      loggedDays: 1,
      kcalVsTarget: 200,
      proteinMetDays: 1,
      averageProteinG: 160,
    })
  })

  it('reports nothing logged as no days', () => {
    expect(foodCheck([day(0, 0, 0)], targets)).toEqual({
      loggedDays: 0,
      kcalVsTarget: 0,
      proteinMetDays: 0,
      averageProteinG: null,
    })
  })
})

describe('intakeCheck', () => {
  const logged = (proteinG: number, kcal: number, mainMeals: number) => ({
    ...day(proteinG, kcal, mainMeals),
    mainMeals,
  })
  const full = [logged(150, 2700, 3), logged(120, 2900, 3)]

  it('averages full days only and names the days left out', () => {
    const lunchOnly = logged(40, 800, 1)
    const check = intakeCheck([...full, lunchOnly, logged(0, 0, 0)], targets)
    expect(check).toMatchObject({ proteinMetDays: 1, proteinDays: 2, leftOut: [lunchOnly] })
    expect(check.full).toMatchObject({ averageProteinG: 135, kcalVsTarget: 0 })
  })

  it('counts a partly logged day that met the target, but not in the averages', () => {
    const check = intakeCheck([...full, logged(145, 1200, 1)], targets)
    expect(check).toMatchObject({ proteinMetDays: 2, proteinDays: 3, leftOut: [] })
    expect(check.full).toMatchObject({ averageProteinG: 135, kcalVsTarget: 0 })
  })

  it('has no average while every day is partly logged', () => {
    const check = intakeCheck([logged(40, 800, 1), logged(145, 1200, 1)], targets)
    expect(check).toMatchObject({ proteinMetDays: 1, proteinDays: 1 })
    expect(check.leftOut).toHaveLength(1)
    expect(check.full.averageProteinG).toBeNull()
  })
})

describe('proteinMet', () => {
  it('needs a logged day at or above 95% of the target', () => {
    expect(proteinMet(day(140, 2000), 140)).toBe(true)
    expect(proteinMet(day(133, 2000), 140)).toBe(true)
    expect(proteinMet(day(132.9, 2000), 140)).toBe(false)
    expect(proteinMet(day(0, 0, 0), 0.1)).toBe(false)
  })
})
