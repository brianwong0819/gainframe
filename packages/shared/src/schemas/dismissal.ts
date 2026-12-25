import { z } from 'zod'

import { localDateSchema, syncedRowSchema } from './row.ts'

// The cards a user can put away: `lowMuscle` for the rest of the week,
// `plateau` for one exercise until its next plateau. `weeklyReport` is no
// longer written (M7-18: the report is a row, not a card), but rows of it are
// stored and synced, so it stays readable.
const dismissibleCardSchema = z.enum(['lowMuscle', 'plateau', 'weeklyReport'])

// The user put a card away on `localDate` (M5-03): `dismissedThisWeek` and
// `suggestsPlateau` say for how long it stays hidden. A synced row, not a
// device setting, so the choice survives a reinstall and holds on every device
// (L-051). One row per dismissal; only `exerciseId` ever changes, when that
// exercise is merged into another (M1-35), so two devices do not conflict.
export const dismissalSchema = syncedRowSchema.extend({
  card: dismissibleCardSchema,
  // The stalled exercise of a `plateau` card (M4-20), null for the others.
  exerciseId: z.uuidv7().nullable(),
  localDate: localDateSchema,
})

export type Dismissal = z.infer<typeof dismissalSchema>
