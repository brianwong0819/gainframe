import type { Dismissal } from '../schemas/dismissal.ts'
import type { LocalDate } from '../schemas/row.ts'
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
