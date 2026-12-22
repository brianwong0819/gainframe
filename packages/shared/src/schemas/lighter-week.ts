import type { z } from 'zod'

import { localDateSchema, syncedRowSchema } from './row.ts'

// A lighter week the user started (M9-10), both days included. A synced row,
// not a device setting, since the app cannot work the choice out again
// (L-051). Kept after it ends: the rules that read earlier workouts leave its
// days out. Ending it early moves `endsOn` back.
export const lighterWeekSchema = syncedRowSchema.extend({
  startsOn: localDateSchema,
  endsOn: localDateSchema,
})

export type LighterWeek = z.infer<typeof lighterWeekSchema>
