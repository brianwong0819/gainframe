/**
 * Counts a screen's reads that have not returned yet and calls `onSettle` the
 * first time none is left. `pending` returns the release for one read; a
 * second call of the same release does nothing. The check waits for a
 * microtask, so a read released in a React commit that also starts the reads
 * of newly mounted children does not settle the screen in between.
 */
export function createSettleCounter(onSettle: () => void) {
  let count = 0
  let settled = false
  const settleIfIdle = () => {
    if (settled || count > 0) return
    settled = true
    onSettle()
  }
  return {
    pending: (): (() => void) => {
      count += 1
      let open = true
      return () => {
        if (!open) return
        open = false
        count -= 1
        if (count === 0) queueMicrotask(settleIfIdle)
      }
    },
    /** Settles at once when nothing was pending at mount. */
    settleIfIdle,
  }
}
