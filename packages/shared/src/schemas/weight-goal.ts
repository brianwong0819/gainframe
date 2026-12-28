import type { z } from 'zod'

import { bodyMetricSchema } from './body-metric.ts'
import { syncedRowSchema } from './row.ts'

// The body weight the user wants to reach (M4-26). A synced row, not a device
// setting (L-051), and not a field of the profile: that row exists only once
// daily targets are set, which a goal does not need. `startKg` is the 7-day
// average on the day the goal was set, so the goal lies above it when gaining
// and below it when losing. One row per user in meaning: every device reads the
// most recently updated live one (`latestWeightGoal`), and removing the goal
// deletes it.
export const weightGoalSchema = syncedRowSchema.extend({
  goalKg: bodyMetricSchema.shape.weightKg,
  startKg: bodyMetricSchema.shape.weightKg,
})

export type WeightGoal = z.infer<typeof weightGoalSchema>
