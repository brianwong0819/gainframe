import { z } from 'zod'

import { syncedRowSchema } from './row.ts'
import { weightUnitSchema } from './workout.ts'

// The weight of the bar one exercise is done with, in one unit, set by the
// user for a bar other than the usual one (M1-18). Kept in its own unit, not
// kg, because it is the figure stamped on the bar: a 45 lb bar stays 45. One
// row per exercise and unit in meaning: every device reads the most recently
// updated one (`latestBarWeights`). 0 is allowed, for a machine whose bar the
// user does not count.
export const exerciseBarSchema = syncedRowSchema.extend({
  exerciseId: z.uuidv7(),
  weightUnit: weightUnitSchema,
  barWeight: z.number().min(0).max(200),
})

export type ExerciseBar = z.infer<typeof exerciseBarSchema>
