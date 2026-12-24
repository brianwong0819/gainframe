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

// The protein page and "Since day one" count on the device, the weekly report
// and the coach on the server (M4-21). All four read the same week here.
describe('days that met the protein target', () => {
  const log = awkwardLog()
  const weekStart = reportWeekStart(AWKWARD_TODAY)
  const dates = weekDates(weekStart)
  const byDay = new Map(
    journeyFoodDays(log.meals, log.mealItems).map((day) => [day.localDate, day]),
  )
  const foodDays = dates.map(
    (localDate) =>
      byDay.get(localDate) ?? { localDate, meals: 0, mainMeals: 0, proteinG: 0, kcal: 0 },
  )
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
      foodDays,
      targets,
      phase: 'bulk',
    })
    const coach = nutritionView({
      from: weekStart,
      today: addDays(weekStart, 7),
      days: foodDays,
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
  })
})
