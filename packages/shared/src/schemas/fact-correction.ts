import { z } from 'zod'

import { syncedRowSchema } from './row.ts'

// What the user says a learned fact (M9-01) really is, for the facts whose
// value the user knows better than the data: the weekdays they train on (1 is
// Monday), the time they usually start, and the energy they keep their weight
// on.
export const factCorrectionValueSchema = z.discriminatedUnion('fact', [
  z.object({
    fact: z.literal('trainingDays'),
    weekdays: z
      .array(z.int().min(1).max(7))
      .max(7)
      .refine((days) => new Set(days).size === days.length, 'Each weekday once'),
  }),
  z.object({
    fact: z.literal('startTime'),
    hour: z.int().min(0).max(23),
    minute: z.int().min(0).max(59),
  }),
  z.object({
    fact: z.literal('maintenanceEnergy'),
    // The same bounds as the profile's energy target.
    kcal: z.int().positive().max(20000),
  }),
])

export type FactCorrectionValue = z.infer<typeof factCorrectionValueSchema>
export type CorrectableFact = FactCorrectionValue['fact']

// The user's correction of a learned fact (M9-02), which the rules respect
// over what they work out. A synced row, not a device setting, since the app
// cannot work the choice out again (L-051). One row per fact in meaning: a
// device updates the latest row for the fact, and every device reads the most
// recently updated one (`latestCorrections`). Deleting the row hands the fact
// back to the rules.
export const factCorrectionSchema = syncedRowSchema.extend({
  correction: factCorrectionValueSchema,
})

export type FactCorrection = z.infer<typeof factCorrectionSchema>
