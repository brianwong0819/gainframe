import {
  addDays,
  dailyProteinG,
  domainConfig,
  type FoodDay,
  intakeCheck,
  type LocalDate,
  type MealDay,
  onTargetDay,
  type Phase,
} from '@gainframe/shared'
import { z } from 'zod'

import { readFoodDays, readWeights } from '../../jobs/user-data.ts'
import { defineTool } from '../tools.ts'

export const nutritionToolConfig = { defaultDays: 7, maxDays: 30 }

const input = z.strictObject({
  days: z
    .int()
    .min(1)
    .max(nutritionToolConfig.maxDays)
    .default(nutritionToolConfig.defaultDays)
    .describe('How many finished days before today to look back; today is listed as well.'),
})

// The days read before today: a short span is too short to show how many meals
// are usual, so the days of the weekly report's habit are read with it.
const daysRead = (span: number) => Math.max(span, domainConfig.journey.foodHabitDays)

// For the description the model reads.
const METS_FROM = `${String(domainConfig.foodCheck.proteinMetShare * 100)}%`

/**
 * The food log of the `span` days before today, and today: each day's protein,
 * energy and meals; the daily targets; and what the protein card and page say
 * about the finished days (`intakeCheck`, M9-13): the averages over the full
 * days, and the days protein was met of those that can be judged. A partly
 * logged day short of the protein target is marked `leftOut`. Today is still
 * being eaten, so it is listed and not judged. `days` are oldest first and end
 * today. From the card's own span on, the span itself shows how many meals are
 * usual, as on the card; for a shorter one all of `days` do, as in the report.
 */
export function nutritionView(input: {
  span: number
  today: LocalDate
  days: readonly (FoodDay & MealDay)[]
  targets: { proteinG: number | null; kcal: number } | null
  phase: Phase | null
}) {
  const { span, targets, phase } = input
  const dated = input.days.map((day, index) => ({
    date: addDays(input.today, index + 1 - input.days.length),
    ...day,
  }))
  const finished = dated.slice(0, -1)
  const inSpan = finished.slice(-span)
  const proteinG = targets?.proteinG ?? null
  // Without a target no day is known to meet it, and the energy is compared with zero.
  const check = intakeCheck(
    inSpan,
    { proteinG: proteinG ?? Infinity, kcal: 0 },
    span >= domainConfig.foodCheck.days ? inSpan : finished,
  )
  const { loggedDays: fullDays, averageProteinG, kcalVsTarget: averageKcal } = check.full
  const leftOut = new Set(check.leftOut)
  return {
    from: addDays(input.today, -span),
    phase,
    targets:
      targets === null
        ? null
        : {
            proteinG,
            // A finished day meets the protein target from here.
            proteinMetFromG:
              proteinG === null
                ? null
                : Math.round(proteinG * domainConfig.foodCheck.proteinMetShare * 10) / 10,
            kcal: targets.kcal,
          },
    days: dated.slice(-span - 1).map((day) => ({
      date: day.date,
      proteinG: Math.round(day.proteinG),
      kcal: Math.round(day.kcal),
      meals: day.meals,
      ...(leftOut.has(day) && { leftOut: true }),
    })),
    fullDays,
    leftOutDays: leftOut.size,
    averageProteinG: averageProteinG === null ? null : Math.round(averageProteinG),
    averageKcal: fullDays === 0 ? null : Math.round(averageKcal),
    // Of these, `proteinMetDays` met the target and `onTargetDays` both targets.
    judgedDays: check.proteinDays,
    proteinMetDays: proteinG === null ? null : check.proteinMetDays,
    onTargetDays:
      targets === null || proteinG === null
        ? null
        : inSpan.filter(
            (day) => !leftOut.has(day) && onTargetDay(day, { proteinG, kcal: targets.kcal }, phase),
          ).length,
  }
}

export const getNutritionSummary = defineTool({
  name: 'get_nutrition_summary',
  description: `The user's food log of the last \`days\` finished days and today: per day protein (g), energy (kcal) and meals logged; the daily protein and energy targets and the phase (bulk, maintain or cut); and over the finished days, as the app's protein page counts them, average protein and energy, days protein was met and days on target. The averages are over the \`fullDays\` only, the days on which every usual meal was logged; days marked \`leftOut\` were logged in part and are in no average or count, so never call one a day of eating too little. The days met are out of \`judgedDays\`. A finished day meets the protein target from ${METS_FROM} of it (\`proteinMetFromG\`). Averages are null when no day was logged in full; say so then. Today is not over and is in no average or count. Use it for questions about eating, protein, calories or the surplus.`,
  input,
  run: async (context, { days }) => {
    const from = addDays(context.today, -daysRead(days))
    const [{ profile }, weights, foodDays] = await Promise.all([
      context.user(),
      readWeights(context.db, context.userId),
      readFoodDays(context.db, context.userId, from, context.today),
    ])
    return nutritionView({
      span: days,
      today: context.today,
      days: foodDays,
      targets:
        profile === null
          ? null
          : {
              proteinG: dailyProteinG(profile, weights.at(-1)?.weightKg),
              kcal: profile.kcalTarget,
            },
      phase: profile?.phase ?? null,
    })
  },
})
