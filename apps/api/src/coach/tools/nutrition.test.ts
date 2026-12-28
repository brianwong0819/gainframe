import {
  addDays,
  intakeCheck,
  journey,
  journeyFoodDays,
  loadRules,
  reportWeekStart,
  summarizeHistory,
  weekDates,
  weeklySnapshot,
} from '@gainframe/shared'
import { AWKWARD_FULL_DAY, AWKWARD_TODAY, awkwardLog } from '@gainframe/shared/awkward-log'
import { describe, expect, it } from 'vitest'

import { nutritionView } from './nutrition.ts'

const NOTHING = { meals: 0, mainMeals: 0, proteinG: 0, kcal: 0 }

// The protein page and "Since day one" count on the device, the weekly report
// and the coach on the server (M4-21). All four read the same week here.
describe('days that met the protein target', () => {
  const log = awkwardLog()
  const weekStart = reportWeekStart(AWKWARD_TODAY)
  const dates = weekDates(weekStart)
  const byDay = new Map(
    journeyFoodDays(log.meals, log.mealItems).map((day) => [day.localDate, day]),
  )
  const foodDays = dates.map((localDate) => byDay.get(localDate) ?? { localDate, ...NOTHING })
  const entries = summarizeHistory({ ...log, load: loadRules(log.custom) })
  const fullDays = foodDays.filter(({ proteinG }) => proteinG === AWKWARD_FULL_DAY.proteinG).length

  // A full day of the log has 130 g.
  it.each([
    { targetG: 130, met: fullDays },
    { targetG: 136, met: fullDays },
    { targetG: 137, met: 0 },
  ])('are the same on the device and the server for $targetG g', ({ targetG, met }) => {
    const targets = { proteinG: targetG, kcal: AWKWARD_FULL_DAY.kcal }
    const report = weeklySnapshot({
      ...log,
      weekStart,
      entries,
      muscles: new Map(),
      weights: [],
      measurements: [],
      foodDays,
      targets,
      phase: 'bulk',
    })
    const coach = nutritionView({
      span: 7,
      today: addDays(weekStart, 7),
      days: [...foodDays, { localDate: addDays(weekStart, 7), ...NOTHING }],
      targets,
      phase: 'bulk',
    })
    const grid = journey({
      today: AWKWARD_TODAY,
      entries,
      lifts: [],
      weights: [],
      foodDays,
      proteinTargetG: targetG,
    })
    expect(fullDays).toBeGreaterThan(0)
    expect(intakeCheck(foodDays, targets).proteinMetDays).toBe(met)
    expect(grid?.protein?.metDays).toBe(met)
    expect(report.facts.protein_days_met?.value).toBe(met)
    expect(coach.proteinMetDays).toBe(met)
    expect(coach.averageProteinG).toBe(report.facts.protein_avg?.value)
    expect(coach.averageKcal).toBe(report.facts.kcal_avg?.value)
    expect(coach.onTargetDays).toBe(report.facts.on_target_days?.value)
  })
})

describe('partly logged days', () => {
  const log = awkwardLog()
  const byDay = new Map(
    journeyFoodDays(log.meals, log.mealItems).map((day) => [day.localDate, day]),
  )
  const targets = { proteinG: 130, kcal: 2600 }
  const today = addDays(AWKWARD_TODAY, 1)
  const daysBefore = (count: number) =>
    Array.from({ length: count }, (_, index) => {
      const localDate = addDays(today, index - count)
      return byDay.get(localDate) ?? { localDate, ...NOTHING }
    })

  // The card reads 14 days and the page up to 30, each on its own.
  it.each([14, 30])('leave the coach the figures of the protein card over %i days', (span) => {
    const card = intakeCheck(daysBefore(span), targets)
    const coach = nutritionView({
      span,
      today,
      days: [...daysBefore(30), { localDate: today, ...NOTHING }],
      targets,
      phase: 'bulk',
    })
    expect(card.leftOut.length).toBeGreaterThan(0)
    expect(coach).toMatchObject({
      fullDays: card.full.loggedDays,
      leftOutDays: card.leftOut.length,
      judgedDays: card.proteinDays,
      proteinMetDays: card.proteinMetDays,
      averageProteinG: Math.round(card.full.averageProteinG ?? NaN),
      averageKcal: Math.round(card.full.kcalVsTarget + targets.kcal),
    })
    expect(coach.days.filter((day) => day.leftOut).map(({ date }) => date)).toEqual(
      card.leftOut.map(({ localDate }) => localDate),
    )
  })

  it('judge nothing when no day was logged in full', () => {
    const snack = { meals: 1, mainMeals: 0, proteinG: 20, kcal: 300 }
    const view = nutritionView({ span: 1, today, days: [snack, NOTHING], targets, phase: 'bulk' })
    expect(view).toMatchObject({
      fullDays: 0,
      judgedDays: 0,
      averageProteinG: null,
      averageKcal: null,
      proteinMetDays: 0,
    })
  })
})
