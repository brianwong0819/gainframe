import { z } from 'zod'

import type { CoachTool, CoachToolContext, CoachToolResult } from './tools.ts'
import { getExerciseProgress } from './tools/exercise-progress.ts'
import { getLearnedFacts } from './tools/learned-facts.ts'
import { getNutritionSummary } from './tools/nutrition.ts'
import { getPlans } from './tools/plans.ts'
import { getPlateaus } from './tools/plateaus.ts'
import { getWeightTrend } from './tools/weight.ts'
import { getWorkouts } from './tools/workouts.ts'

// The tools the coach endpoint (M6-03) offers the model, in the order given.
export const COACH_TOOLS: readonly CoachTool[] = [
  getWorkouts,
  getExerciseProgress,
  getPlans,
  getNutritionSummary,
  getWeightTrend,
  getPlateaus,
  getLearnedFacts,
]

/**
 * The tools as the provider declares them: name, description and the JSON
 * schema of the parameters the model writes (the input side, so a parameter
 * with a default is optional).
 */
export const coachToolDefinitions = () =>
  COACH_TOOLS.map(({ name, description, input }) => ({
    name,
    description,
    inputSchema: z.toJSONSchema(input, { io: 'input' }),
  }))

/**
 * Runs the tool the model called with the parameters it wrote. An unknown
 * tool or invalid parameters return an error the model can read and correct;
 * a failed database read rejects.
 */
export function runCoachTool(
  context: CoachToolContext,
  call: { name: string; input: unknown },
): Promise<CoachToolResult> {
  const tool = COACH_TOOLS.find(({ name }) => name === call.name)
  if (tool === undefined) {
    return Promise.resolve({ ok: false, error: `No tool named ${call.name}.` })
  }
  return tool.call(context, call.input)
}
