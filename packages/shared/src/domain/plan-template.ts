import { BUILT_IN_EXERCISES } from '../built-in-exercises.ts'
import { domainConfig } from '../config.ts'
import { type Equipment, equipmentSchema, type MuscleGroup } from '../schemas/exercise.ts'
import type { PlanTemplate } from '../schemas/plan-template.ts'
import { TRAINED_MUSCLES, type TrainedMuscle } from './muscle-volume.ts'

const byId = new Map(BUILT_IN_EXERCISES.map((exercise) => [exercise.id, exercise]))

/**
 * A template's planned sets per muscle group in a week, counted as the muscle
 * map counts done sets (1 for the primary muscle, `secondaryShare` for each
 * secondary one) and scaled from one rotation of its days to `daysPerWeek`
 * sessions.
 */
export function planTemplateWeeklySets(template: PlanTemplate): Record<TrainedMuscle, number> {
  const { secondaryShare } = domainConfig.muscleVolume
  const perRotation = new Map<TrainedMuscle, number>()
  const add = (muscle: MuscleGroup, sets: number) => {
    if (muscle !== 'full_body') perRotation.set(muscle, (perRotation.get(muscle) ?? 0) + sets)
  }
  for (const item of template.days.flatMap((day) => day.items)) {
    const exercise = byId.get(item.exerciseId)
    if (!exercise) continue
    add(exercise.muscle, item.targetSets)
    for (const muscle of exercise.secondaryMuscles) add(muscle, item.targetSets * secondaryShare)
  }
  const scale = template.daysPerWeek / template.days.length
  const weekly: Record<TrainedMuscle, number> = {
    chest: 0,
    back: 0,
    shoulders: 0,
    biceps: 0,
    triceps: 0,
    forearms: 0,
    quads: 0,
    hamstrings: 0,
    glutes: 0,
    calves: 0,
    core: 0,
  }
  for (const muscle of TRAINED_MUSCLES) {
    weekly[muscle] = (perRotation.get(muscle) ?? 0) * scale
  }
  return weekly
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
