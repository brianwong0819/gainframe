import { BUILT_IN_EXERCISES } from '../built-in-exercises.ts'
import { type Equipment, equipmentSchema } from '../schemas/exercise.ts'
import type { PlanTemplate } from '../schemas/plan-template.ts'
import { exerciseMuscles, type TrainedMuscle } from './muscle-volume.ts'
import { plannedWeeklySets } from './planned-sets.ts'

const byId = new Map(BUILT_IN_EXERCISES.map((exercise) => [exercise.id, exercise]))

/**
 * A template's planned sets per muscle group in a week (`plannedWeeklySets`),
 * with `daysPerWeek` sessions over its days.
 */
export function planTemplateWeeklySets(template: PlanTemplate): Record<TrainedMuscle, number> {
  return plannedWeeklySets(
    template.days.flatMap((day) => day.items),
    exerciseMuscles([]),
    { days: template.days.length, daysPerWeek: template.daysPerWeek },
  )
}

/** The equipment a template needs, in the order of `equipmentSchema`, without bodyweight. */
export function planTemplateEquipment(template: PlanTemplate): Equipment[] {
  const needed = new Set<Equipment>()
  for (const item of template.days.flatMap((day) => day.items)) {
    const equipment = byId.get(item.exerciseId)?.equipment
    if (equipment && equipment !== 'bodyweight') needed.add(equipment)
  }
  return equipmentSchema.options.filter((equipment) => needed.has(equipment))
}
