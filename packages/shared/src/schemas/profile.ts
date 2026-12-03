import { z } from 'zod'

import { instantSchema, syncedRowSchema } from './row.ts'

// How the daily protein target is set. fixed: `proteinValue` is grams a day.
// perKg: `proteinValue` is grams per kg of body weight, so the daily target
// follows the latest weigh-in (`dailyProteinG`).
export const proteinModeSchema = z.enum(['fixed', 'perKg'])

// For the energy estimate only (Mifflin-St Jeor has a term for each).
export const sexSchema = z.enum(['male', 'female'])

// Physical activity level, training included; config holds each one's factor.
export const activityLevelSchema = z.enum(['sedentary', 'light', 'moderate', 'high', 'veryHigh'])

// What the targets aim at: a surplus to gain, energy balance, or a deficit.
export const phaseSchema = z.enum(['bulk', 'maintain', 'cut'])

// An IANA time zone name the runtime knows ("Asia/Kuala_Lumpur").
const timeZoneSchema = z
  .string()
  .min(1)
  .max(64)
  .refine((zone) => {
    try {
      new Intl.DateTimeFormat('en', { timeZone: zone })
      return true
    } catch {
      return false
    }
  }, 'Unknown time zone')

// The user's goals. One per user in meaning: two devices that set targets
// before their first sync can each create a row, and every device reads the
// most recently updated one (`currentProfile` in the web app), so the latest
// change wins as it does for any row. The body fields (M4-01, moved forward on
// 2026-11-23) are optional and used only for the estimate; null until the user
// fills in the calculator. `timeZone` (M5-01) is the zone of the device that
// last wrote it, kept current by each device on launch, so a server job can
// work out the user's evening or Monday; null until a device has written it.
// `kcalTargetSetAt` (M5-01) is when the energy target or the phase last
// changed, which the energy target suggestion (M4-11) waits three weeks from;
// `updatedAt` also moves with the time zone and the protein target.
export const profileSchema = syncedRowSchema.extend({
  proteinMode: proteinModeSchema,
  proteinValue: z.number().positive().max(1000),
  kcalTarget: z.int().positive().max(20000),
  sex: sexSchema.nullable(),
  birthYear: z.int().min(1900).max(2100).nullable(),
  heightCm: z.number().min(100).max(250).nullable(),
  activityLevel: activityLevelSchema.nullable(),
  phase: phaseSchema.nullable(),
  timeZone: timeZoneSchema.nullable(),
  kcalTargetSetAt: instantSchema.nullable(),
})

export type ProteinMode = z.infer<typeof proteinModeSchema>
export type Profile = z.infer<typeof profileSchema>
export type Sex = z.infer<typeof sexSchema>
export type ActivityLevel = z.infer<typeof activityLevelSchema>
export type Phase = z.infer<typeof phaseSchema>
