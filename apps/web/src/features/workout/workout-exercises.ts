import type { Exercise, WeightUnit } from '@gainframe/shared'
import { useLocale } from 'next-intl'

import { db, weightUnits } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'

import { exerciseName } from '../exercises/library'
import { findExercise } from './exercise-info'

// Custom exercises including deleted ones, so names never go missing.
const allCustomExercises = (): Promise<Exercise[]> => db.exercises.toArray()
const loadWeightUnits = () => weightUnits.all()
const noExercises: Exercise[] = []

export interface WorkoutExercises {
  custom: Exercise[]
  nameOf: (exerciseId: string) => string
  unitOf: (exerciseId: string) => WeightUnit
}

// The names and units of the exercises on the workout page.
export function useWorkoutExercises(): WorkoutExercises {
  const locale = useLocale()
  const custom = useLiveQuery(allCustomExercises) ?? noExercises
  const units = useLiveQuery(loadWeightUnits)
  return {
    custom,
    nameOf: (exerciseId) => exerciseName(findExercise(exerciseId, custom), locale),
    unitOf: (exerciseId) => units?.get(exerciseId) ?? 'kg',
  }
}
