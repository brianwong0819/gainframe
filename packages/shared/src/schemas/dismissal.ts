import { z } from 'zod'

import { localDateSchema, syncedRowSchema } from './row.ts'

// The cards a user can put away for the rest of the week. `weeklyReport` is no
// longer written (M7-18: the report is a row, not a card), but rows of it are
// stored and synced, so it stays readable.
const dismissibleCardSchema = z.enum(['lowMuscle', 'weeklyReport'])

// The user put a card away on `localDate` (M5-03): it stays hidden until the
// next Monday (`dismissedThisWeek`). A synced row, not a device setting, so
// the choice survives a reinstall and holds on every device (L-051). One row
// per dismissal; rows are never updated, so two devices cannot conflict.
export const dismissalSchema = syncedRowSchema.extend({
  card: dismissibleCardSchema,
  localDate: localDateSchema,
})

export type Dismissal = z.infer<typeof dismissalSchema>
