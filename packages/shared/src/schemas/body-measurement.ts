import { z } from 'zod'

import { instantSchema, localDateSchema, syncedRowSchema } from './row.ts'

// Where the tape goes, from the top of the body down, which is also the order
// the app lists them in. The limbs are measured one side at a time.
export const bodySiteSchema = z.enum([
  'shoulders',
  'chest',
  'leftArm',
  'rightArm',
  'waist',
  'hips',
  'leftThigh',
  'rightThigh',
  'leftCalf',
  'rightCalf',
])

export type BodySite = z.infer<typeof bodySiteSchema>

// One circumference (ROADMAP M4-18): one row per site and day, so a day on
// which only the arms were measured says nothing about the rest.
export const bodyMeasurementSchema = syncedRowSchema.extend({
  measuredAt: instantSchema,
  localDate: localDateSchema,
  site: bodySiteSchema,
  valueCm: z.number().min(10).max(250),
})

export type BodyMeasurement = z.infer<typeof bodyMeasurementSchema>
