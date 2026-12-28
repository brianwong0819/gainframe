import {
  type DailyWeight,
  type Phase,
  rateStatus,
  type RateStatus,
  targetRate,
  weeklyAverages,
  weeklyRate,
} from '@gainframe/shared'
import { z } from 'zod'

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

// The coach keeps the words its prompt was evaluated with (M4-27): a weight
// that moves the wrong way is too slow, and the signed rate says which way.
const coachStatus = (status: RateStatus) =>
  status === 'losing' || status === 'gaining' ? 'tooSlow' : status

/**
 * The body weight trend as the weight page shows it: the first and latest
 * weigh-in, the averages of the last `weeks` seven-day spans with their
 * change, the weekly rate (null until enough weigh-ins), and the phase's
 * target rate and whether the rate is in it.
 */
export function weightView(input: {
  days: readonly DailyWeight[]
  weeks: number
  phase: Phase | null
}) {
  const first = input.days[0]
  const latest = input.days.at(-1)
  const rate = weeklyRate(input.days)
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
    weeklyRate:
      rate === null
        ? null
        : {
            kgPerWeek: kg(rate.kgPerWeek),
            pctPerWeek: kg(rate.pctPerWeek),
            status: coachStatus(rateStatus(rate.pctPerWeek, input.phase)),
          },
    // Percent of body weight per week.
    targetPctPerWeek: target,
  }
}

export const getWeightTrend = defineTool({
  name: 'get_weight_trend',
  description:
    "The user's body weight in kg: first and latest weigh-in, the averages of the last `weeks` seven-day spans with the change from the span before, the weekly rate (kg and percent of body weight per week) and whether it is in the target range for the phase (bulk, maintain or cut). Use it for questions about weight gain, the rate of gain or whether to eat more.",
  input,
  run: async (context, { weeks }) => {
    const [{ profile }, days] = await Promise.all([
      context.user(),
      readWeights(context.db, context.userId),
    ])
    return weightView({ days, weeks, phase: profile?.phase ?? null })
  },
})
