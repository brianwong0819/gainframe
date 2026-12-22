import {
  activePlanOf,
  exerciseMuscles,
  type LocalDate,
  lowMuscle,
  lowMusclePlan,
  planFit,
  trainingFrequency,
} from '@gainframe/shared'

import { db } from '@/db/client'
import { readMuscleData } from '@/features/progress/use-muscle-week'

import { readPlanRows } from './plan-sets'

/**
 * Whether a plan trains each muscle enough, and Today's low-volume rule with
 * what it asks of the current plan. The plan's page and Today's card both read
 * this, so they judge the plan by the same figures. `planId` is the plan to
 * judge, the current one without it.
 */
export async function readPlanFit(today: LocalDate, planId?: string) {
  const [data, planRows, lighterWeeks, corrections] = await Promise.all([
    readMuscleData(),
    readPlanRows(),
    db.lighterWeeks.toArray(),
    db.factCorrections.toArray(),
  ])
  const muscles = exerciseMuscles(data.custom)
  const frequency = trainingFrequency({ ...data, today, corrections })
  const fitOf = (id: string | undefined) =>
    planFit({
      planDays: planRows.planDays.filter((day) => day.planId === id),
      planItems: planRows.planItems,
      custom: data.custom,
      frequency,
    })
  const currentId = activePlanOf(planRows.plans)?.id
  const current = fitOf(currentId)
  const low = lowMuscle({ ...data, muscles, today, lighterWeeks })
  return {
    data,
    muscles,
    low,
    lowPlan:
      low === null ? null : lowMusclePlan({ ...data, ...planRows, low, fit: current, today }),
    fit: planId === undefined || planId === currentId ? current : fitOf(planId),
    isCurrent: planId === undefined || planId === currentId,
  }
}
