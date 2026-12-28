import {
  type BodyMeasurement,
  type BodyMetric,
  type LocalDate,
  type WeightGoal,
} from '@gainframe/shared'

import { row, weekday } from './sample-row'

const bodyConfig = {
  // Local minutes after midnight.
  weighIn: 7 * 60 + 30,
  startWeightKg: 62,
  gainPerWeekKg: 0.28,
  goalWeightKg: 70,
  // Day-to-day noise by weekday, Sunday first; the same every week, so each
  // week's average rises by the gain alone. No weigh-in on Sundays.
  weightNoiseKg: [0, 0.2, -0.1, 0.3, -0.2, 0.1, -0.3],
  skippedWeekday: 0,
  // Tape measurements every other week: where each site starts and its gain
  // each time, the waist rising least.
  measureEveryDays: 14,
  measurementsCm: [
    { site: 'chest', start: 91, gain: 0.6 },
    { site: 'leftArm', start: 30.2, gain: 0.3 },
    { site: 'rightArm', start: 30.5, gain: 0.3 },
    { site: 'waist', start: 74.5, gain: 0.2 },
  ],
} as const

/** The sample's body rows (`demoData`): the weigh-ins, the goal weight and the tape measurements. */
export function sampleBody({
  now,
  firstDay,
  at,
  dateOf,
}: {
  now: Date
  // Days from the first day of the sample to today.
  firstDay: number
  at: (daysAgo: number, minute: number) => number
  dateOf: (instant: number) => LocalDate
}): { bodyMetrics: BodyMetric[]; bodyMeasurements: BodyMeasurement[]; weightGoals: WeightGoal[] } {
  // Weigh-ins: six mornings a week, rising at the bulking rate.
  const bodyMetrics: BodyMetric[] = []
  for (let daysAgo = firstDay; daysAgo >= 0; daysAgo -= 1) {
    const measured = at(daysAgo, bodyConfig.weighIn)
    const day = weekday(dateOf(measured))
    if (measured > now.getTime() || day === bodyConfig.skippedWeekday) continue
    const noise = bodyConfig.weightNoiseKg[day] ?? 0
    const trend = bodyConfig.startWeightKg + ((firstDay - daysAgo) / 7) * bodyConfig.gainPerWeekKg
    bodyMetrics.push({
      ...row(measured),
      measuredAt: new Date(measured).toISOString(),
      localDate: dateOf(measured),
      weightKg: Math.round((trend + noise) * 10) / 10,
      bodyFatPct: null,
      skeletalMuscleKg: null,
      fatMassKg: null,
      source: 'manual',
    })
  }

  // The goal weight, set on the first day.
  const weightGoals: WeightGoal[] = [
    {
      ...row(at(firstDay, bodyConfig.weighIn)),
      goalKg: bodyConfig.goalWeightKg,
      startKg: bodyConfig.startWeightKg,
    },
  ]

  const bodyMeasurements: BodyMeasurement[] = []
  for (let time = 0; time * bodyConfig.measureEveryDays <= firstDay; time += 1) {
    const measured = at(firstDay - time * bodyConfig.measureEveryDays, bodyConfig.weighIn)
    if (measured > now.getTime()) continue
    for (const { site, start, gain } of bodyConfig.measurementsCm) {
      bodyMeasurements.push({
        ...row(measured),
        measuredAt: new Date(measured).toISOString(),
        localDate: dateOf(measured),
        site,
        valueCm: Math.round((start + time * gain) * 10) / 10,
      })
    }
  }

  return { bodyMetrics, bodyMeasurements, weightGoals }
}
