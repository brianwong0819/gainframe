import { domainConfig } from '../config.ts'
import type { WorkoutSet } from '../schemas/workout.ts'
import { builtInId } from '../built-in-exercises.ts'

// Cardio energy (M1-14): the machine's own figure when the user typed one,
// else MET × body weight (kg) × hours. Shown only; never added to the daily
// energy target, whose activity factor already covers training.

const metById = new Map(
  Object.entries(domainConfig.cardioMet).map(([n, met]) => [builtInId(Number(n)), met]),
)

// The MET value of a built-in cardio exercise; null for any other exercise.
export function cardioMet(exerciseId: string): number | null {
  return metById.get(exerciseId) ?? null
}

export interface CardioEnergy {
  kcal: number
  // True when any part of it is MET × body weight rather than the machine's figure.
  estimated: boolean
}

// The energy of a cardio exercise's sets, rounded to whole kcal. Each set uses
// its machine figure when it has one, else the estimate; null when a set has
// neither (no MET for the exercise or no body weight yet), since a total
// missing a set would read as complete.
export function cardioEnergy(
  sets: readonly Pick<WorkoutSet, 'exerciseId' | 'durationS' | 'energyKcal'>[],
  bodyWeightKg: number | null,
): CardioEnergy | null {
  if (sets.length === 0) return null
  let kcal = 0
  let estimated = false
  for (const set of sets) {
    if (set.energyKcal !== null) {
      kcal += set.energyKcal
      continue
    }
    const met = cardioMet(set.exerciseId)
    if (met === null || bodyWeightKg === null || set.durationS === null) return null
    kcal += (met * bodyWeightKg * set.durationS) / 3600
    estimated = true
  }
  return { kcal: Math.round(kcal), estimated }
}

// The body weight a workout's energy is estimated with: the last weigh-in on
// or before its day, else the first one after it; null with no weigh-in.
export function bodyWeightOn(
  rows: readonly { localDate: string; weightKg: number }[],
  localDate: string,
): number | null {
  const sorted = rows.toSorted((a, b) => a.localDate.localeCompare(b.localDate))
  const before = sorted.filter((row) => row.localDate <= localDate).at(-1)
  return (before ?? sorted[0])?.weightKg ?? null
}
