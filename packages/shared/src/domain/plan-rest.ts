import { domainConfig } from '../config.ts'
import type { LogType } from '../schemas/exercise.ts'
import type { PlanItem } from '../schemas/plan.ts'
import { restSeconds } from './rest.ts'

// The rest one item of the current plan gives, in seconds.
export interface PlanRest {
  itemId: string
  planDayId: string
  exerciseId: string
  restS: number
}

export interface PlanRestChange {
  itemId: string
  fromS: number
  toS: number
}

/**
 * The rests of a plan's items that the rest habit speaks for: weight-and-reps
 * exercises outside supersets, the only ones `restGaps` measures. An item set
 * to no rest is the user's choice and is left out.
 */
export function planRests(
  items: readonly PlanItem[],
  exerciseOf: (exerciseId: string) => { restS: number | null; logType: LogType },
): PlanRest[] {
  return items.flatMap(({ id, planDayId, exerciseId, supersetGroup, restS: own }) => {
    const exercise = exerciseOf(exerciseId)
    const restS = restSeconds(own, exercise.restS)
    if (supersetGroup !== null || exercise.logType !== 'weight_reps' || restS === 0) return []
    return [{ itemId: id, planDayId, exerciseId, restS }]
  })
}

/**
 * Every rest moved by `byS`, as absolute values so applying them twice changes
 * nothing. A rest never drops under one `restRoundS` step, since 0 means no
 * rest; a rest already there is left out.
 */
export function shiftedRests(rests: readonly PlanRest[], byS: number): PlanRestChange[] {
  return rests.flatMap(({ itemId, restS }) => {
    const toS = Math.max(domainConfig.learnedFacts.restRoundS, restS + byS)
    return toS === restS ? [] : [{ itemId, fromS: restS, toS }]
  })
}
