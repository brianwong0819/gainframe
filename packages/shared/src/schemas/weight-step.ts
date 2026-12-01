import { z } from 'zod'

import { equipmentSchema } from './exercise.ts'
import { syncedRowSchema } from './row.ts'
import { weightUnitSchema } from './workout.ts'

// How much one tap on the weight stepper adds for one kind of equipment in one
// unit, set by the user because racks differ between gyms (M4-09). The step is
// kept in its own unit, not converted to kg: the stepper moves on a grid of
// the unit shown, and 5 lb stored as 2.27 kg would not read back as 5. One row
// per equipment and unit in meaning: every device reads the most recently
// updated one (`latestWeightSteps`); equipment without a row uses
// `domainConfig.weightStepKg` or `weightStepLb`.
export const weightStepSchema = syncedRowSchema.extend({
  equipment: equipmentSchema,
  weightUnit: weightUnitSchema,
  step: z.number().positive().max(50),
})

export type WeightStep = z.infer<typeof weightStepSchema>
