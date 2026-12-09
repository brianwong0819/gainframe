import { z } from 'zod'

import { domainConfig } from '../config.ts'
import { syncedRowSchema } from './row.ts'

// Whether the workout suggests adding weight (M4-10) and after how many
// workouts in a row at the top of the range (M4-15), chosen by the user. A
// synced row, not a device setting, so the choice follows the account (L-051).
// One row per user in meaning: two devices that set it before their first sync
// can each create a row, and every device reads the most recently updated one
// (`latestProgressionSetting`); without a row the suggestion is on with
// `domainConfig.progression.topWorkouts`.
export const progressionSettingSchema = syncedRowSchema.extend({
  enabled: z.boolean(),
  topWorkouts: z.int().min(1).max(domainConfig.progression.topWorkoutsMax),
})

export type ProgressionSetting = z.infer<typeof progressionSettingSchema>
