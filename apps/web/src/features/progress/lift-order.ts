interface OrderedLift {
  points: readonly { localDate: string }[]
  recent: number
  stalled: object | null
}

/**
 * The order the lifts are listed in: a stalled one first, since it is the one
 * to act on (M4-20), then the most trained in the last twelve weeks, the one
 * with more workouts shown, and the one trained last.
 */
export function compareLifts(a: OrderedLift, b: OrderedLift): number {
  return (
    Number(b.stalled !== null) - Number(a.stalled !== null) ||
    b.recent - a.recent ||
    b.points.length - a.points.length ||
    (b.points.at(-1)?.localDate ?? '').localeCompare(a.points.at(-1)?.localDate ?? '')
  )
}
