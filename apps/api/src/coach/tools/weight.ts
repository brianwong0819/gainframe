import {
  type DailyWeight,
  latestWeightGoal,
  type LocalDate,
  type Phase,
  rateStatus,
  targetRate,
  weeklyAverages,
  weeklyRate,
  type WeightGoal,
  weightGoalProgress,
  weightGoalSchema,
  weighInOverdue,
} from '@gainframe/shared'
import { eq } from 'drizzle-orm'
import { z } from 'zod'

import { weightGoals } from '../../db/schema.ts'
import { readWeights } from '../../jobs/user-data.ts'
import { defineTool } from '../tools.ts'

export const weightToolConfig = { defaultWeeks: 8, maxWeeks: 26 }

const input = z.strictObject({
  weeks: z
    .int()
    .min(1)
    .max(weightToolConfig.maxWeeks)
    .default(weightToolConfig.defaultWeeks)
    .describe('How many weekly averages to return, newest first.'),
})

const kg = (value: number) => Math.round(value * 100) / 100

// The goal weight as its row on the weight page says it: what is left and the
// month it is reached, or why no month can be named. `progress` is null before
// the first weigh-in.
function goalView(goal: WeightGoal, days: readonly DailyWeight[], today: LocalDate) {
  const progress = weightGoalProgress(goal, days, today)
  if (progress?.kind !== 'left') return { goalKg: goal.goalKg, progress: progress?.kind ?? null }
  const { leftKg, arrival } = progress
  return {
    goalKg: goal.goalKg,
    progress: progress.kind,
    leftKg,
    arrival: arrival.kind === 'month' ? arrival.month.slice(0, 7) : arrival.kind,
  }
}

/**
 * The body weight trend as the weight page shows it: the first and latest
 * weigh-in, the averages of the last `weeks` seven-day spans with their
 * change, the weekly rate (null until enough weigh-ins, and once the last one
 * is too old to speak of now), the phase's target rate and whether the rate is
 * in it, and the goal weight.
 */
export function weightView(input: {
  days: readonly DailyWeight[]
  weeks: number
  phase: Phase | null
  goal: WeightGoal | null
  today: LocalDate
}) {
  const first = input.days[0]
  const latest = input.days.at(-1)
  const overdue = latest !== undefined && weighInOverdue(latest.localDate, input.today)
  const rate = overdue ? null : weeklyRate(input.days)
  const target = targetRate(input.phase)
  return {
    phase: input.phase,
    weighIns: input.days.length,
    first: first === undefined ? null : { date: first.localDate, weightKg: kg(first.weightKg) },
    latest: latest === undefined ? null : { date: latest.localDate, weightKg: kg(latest.weightKg) },
    weeklyAverages: weeklyAverages(input.days, input.weeks).map((week) => ({
      from: week.from,
      to: week.to,
      averageKg: kg(week.averageKg),
      changeKg: week.changeKg === null ? null : kg(week.changeKg),
    })),
    weighInOverdue: overdue,
    weeklyRate:
      rate === null
        ? null
        : {
            kgPerWeek: kg(rate.kgPerWeek),
            pctPerWeek: kg(rate.pctPerWeek),
            status: rateStatus(rate.pctPerWeek, input.phase),
          },
    // Percent of body weight per week.
    targetPctPerWeek: target,
    goal: input.goal === null ? null : goalView(input.goal, input.days, input.today),
  }
}

export const getWeightTrend = defineTool({
  name: 'get_weight_trend',
  description:
    "The user's body weight in kg: first and latest weigh-in, the averages of the last `weeks` seven-day spans with the change from the span before, the weekly rate (kg and percent of body weight per week), the target range for the phase (bulk, maintain or cut) and the goal weight. The rate's `status` is `onTarget`; `tooSlow` or `tooFast` in the phase's direction; `losing` (the weight falls on a bulk) or `gaining` (it rises on a cut), which are the wrong direction, not a slow one; or `offTarget` when maintaining. The rate is null with too few weigh-ins, or when `weighInOverdue` says the last one is too old to judge from. `goal` is null when the user set none; `progress` is `reached` or `left` with the kg to go, and `arrival` is the month (YYYY-MM) it is reached at the pace of the last four weeks, or why none can be named: `overdue` (no recent weigh-in), `fewWeighIns`, `notCloser` (standing still or moving away) or `tooFar` (more than a year). Give that month as an estimate and work out no other date. Use it for questions about weight gain, the rate of gain, the goal weight or whether to eat more.",
  input,
  run: async (context, { weeks }) => {
    const [{ profile }, days, goalRows] = await Promise.all([
      context.user(),
      readWeights(context.db, context.userId),
      context.db.select().from(weightGoals).where(eq(weightGoals.userId, context.userId)),
    ])
    return weightView({
      days,
      weeks,
      phase: profile?.phase ?? null,
      goal: latestWeightGoal(z.array(weightGoalSchema).parse(goalRows)),
      today: context.today,
    })
  },
})
