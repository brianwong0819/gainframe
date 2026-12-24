import type { Dismissal } from '../schemas/dismissal.ts'
import type { BuiltInExercise } from '../schemas/exercise.ts'
import type { LocalDate } from '../schemas/row.ts'
import type { TrainedMuscle } from './muscle-volume.ts'
import type { Plateau } from './plateau.ts'
import { weekDates } from './week.ts'

/**
 * Whether one card's `dismissals` hold one made during `today`'s week,
 * Monday to Sunday: a dismissal hides a card until the next Monday, whatever
 * day it was made on.
 */
export function dismissedThisWeek(
  dismissals: readonly Pick<Dismissal, 'localDate' | 'deletedAt'>[],
  today: LocalDate,
): boolean {
  const week = weekDates(today)
  return dismissals.some(
    (dismissal) => dismissal.deletedAt === null && week.includes(dismissal.localDate),
  )
}

/**
 * Whether Today suggests what to do about an exercise's plateau (M4-20).
 * `lowMuscle` is the group Today's low-volume card names, put away or not: that
 * card already asks for more sets of it, so it speaks for the group's lifts too.
 * A dismissal holds for the plateau it was made in. One that starts later, from
 * a new best, a break or a lighter week, is suggested again.
 */
export function suggestsPlateau(input: {
  exercise: Pick<BuiltInExercise, 'id' | 'muscle'>
  plateau: Pick<Plateau, 'flatSince'>
  lowMuscle: TrainedMuscle | null
  dismissals: readonly Pick<Dismissal, 'card' | 'exerciseId' | 'localDate' | 'deletedAt'>[]
}): boolean {
  const { exercise, plateau, lowMuscle, dismissals } = input
  if (exercise.muscle === lowMuscle) return false
  return !dismissals.some(
    (dismissal) =>
      dismissal.deletedAt === null &&
      dismissal.card === 'plateau' &&
      dismissal.exerciseId === exercise.id &&
      dismissal.localDate > plateau.flatSince,
  )
}
