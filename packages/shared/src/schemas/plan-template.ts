import { z } from 'zod'

import { planDaySchema, planItemSchema, planSchema } from './plan.ts'

const planTemplateSplitSchema = z.enum(['full_body', 'upper_lower', 'push_pull_legs'])
const planTemplateLevelSchema = z.enum(['beginner', 'intermediate'])
const planTemplateGoalSchema = z.enum(['hypertrophy', 'strength_hypertrophy'])

const textSchema = z.string().trim().min(1).max(240)

// One exercise of a template day. `exerciseId` is a built-in exercise; rest is
// left to the exercise's default, which already follows the rest guidance in
// the library.
const planTemplateItemSchema = z
  .object({
    exerciseId: planItemSchema.shape.exerciseId,
    targetSets: planItemSchema.shape.targetSets,
    repsMin: planItemSchema.shape.repsMin,
    repsMax: planItemSchema.shape.repsMax,
  })
  .refine((item) => item.repsMin <= item.repsMax, {
    error: 'The rep range cannot end below its start',
    path: ['repsMax'],
  })

const planTemplateDaySchema = z.object({
  nameZh: planDaySchema.shape.name,
  nameEn: planDaySchema.shape.name,
  items: z.array(planTemplateItemSchema).min(1),
})

// A ready-made plan a user can copy into their own plans. Templates ship as a
// constant (like the built-in exercises), never as rows. `daysPerWeek` is how
// often the rotation of `days` is trained; `suits` says who the template is
// for and `why` gives the reasons behind its layout, in both languages.
export const planTemplateSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  split: planTemplateSplitSchema,
  level: planTemplateLevelSchema,
  goal: planTemplateGoalSchema,
  daysPerWeek: z.int().min(2).max(6),
  nameZh: planSchema.shape.name,
  nameEn: planSchema.shape.name,
  suitsZh: textSchema,
  suitsEn: textSchema,
  whyZh: z.array(textSchema).min(1).max(3),
  whyEn: z.array(textSchema).min(1).max(3),
  days: z.array(planTemplateDaySchema).min(1).max(6),
})

export type PlanTemplateSplit = z.infer<typeof planTemplateSplitSchema>
export type PlanTemplateLevel = z.infer<typeof planTemplateLevelSchema>
export type PlanTemplateGoal = z.infer<typeof planTemplateGoalSchema>
export type PlanTemplate = z.infer<typeof planTemplateSchema>
