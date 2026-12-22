import {
  type Exercise,
  journeyLifts,
  type JourneyLift,
  type Workout,
  type WorkoutSet,
} from '@gainframe/shared'

import { findLibraryEntry, type LibraryEntry } from '@/features/exercises/library'

/**
 * Each logged exercise's strength history (`journeyLifts`) with its library
 * entry. "Since day one" and "What it knows about you" read the same lifts.
 */
export function liftsOf(input: {
  workouts: readonly Workout[]
  sets: readonly WorkoutSet[]
  custom: readonly Exercise[]
}): { lifts: JourneyLift[]; exercises: Map<string, LibraryEntry> } {
  const lifts = journeyLifts(input)
  const exercises = new Map<string, LibraryEntry>()
  for (const { exerciseId } of lifts) {
    const entry = findLibraryEntry(exerciseId, input.custom)
    if (entry !== undefined) exercises.set(exerciseId, entry)
  }
  return { lifts, exercises }
}
