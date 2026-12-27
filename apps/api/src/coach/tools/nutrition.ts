import {
  addDays,
  dailyProteinG,
  type FoodDay,
  type LocalDate,
  onTargetDay,
  type Phase,
  proteinMet,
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
    .describe('How many days back from today to look, today included.'),
})

const average = (values: readonly number[]) =>
  values.length === 0
    ? null
    : Math.round(values.reduce((sum, value) => sum + value, 0) / values.length)

/**
 * The food log of `from` to today: each day's protein, energy and meals;
 * the daily targets; and, over the days with a meal logged, the averages, the
 * days protein was met and the days on target (`onTargetDay`). Today is still being eaten, so it is
 * listed but left out of the averages and counts. Partly logged days still
 * count, unlike in the weekly report (M5-09): the description, which the model
 * reads, says so, and a change to it needs a run of `pnpm eval:coach`.
 */
export function nutritionView(input: {
  from: LocalDate
  today: LocalDate
  days: readonly FoodDay[]
  targets: { proteinG: number | null; kcal: number } | null
  phase: Phase | null
}) {
  const { targets } = input
  const dated = input.days.map((day, index) => ({ date: addDays(input.from, index), ...day }))
  const logged = dated.filter((day) => day.meals > 0 && day.date < input.today)
  const proteinG = targets?.proteinG ?? null
  return {
    from: input.from,
    phase: input.phase,
    targets: targets === null ? null : { proteinG, kcal: targets.kcal },
    days: dated.map(({ date, proteinG: protein, kcal, meals }) => ({
      date,
      proteinG: Math.round(protein),
      kcal: Math.round(kcal),
      meals,
    })),
    // Days before today with at least one meal logged.
    loggedDays: logged.length,
    averageProteinG: average(logged.map((day) => day.proteinG)),
    averageKcal: average(logged.map((day) => day.kcal)),
    proteinMetDays:
      proteinG === null ? null : logged.filter((day) => proteinMet(day, proteinG)).length,
    onTargetDays:
      targets === null || proteinG === null
        ? null
        : logged.filter((day) => onTargetDay(day, { proteinG, kcal: targets.kcal }, input.phase))
            .length,
  }
}

export const getNutritionSummary = defineTool({
  name: 'get_nutrition_summary',
  description:
    "The user's food log of the last `days` days: per day protein (g), energy (kcal) and meals logged; the daily protein and energy targets and the phase (bulk, maintain or cut); and over the finished days with a meal logged, average protein and energy, days protein was met and days on target. Use it for questions about eating, protein, calories or the surplus.",
  input,
  run: async (context, { days }) => {
    const from = addDays(context.today, 1 - days)
    const [{ profile }, weights, foodDays] = await Promise.all([
      context.user(),
      readWeights(context.db, context.userId),
      readFoodDays(context.db, context.userId, from, context.today),
    ])
    return nutritionView({
      from,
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
