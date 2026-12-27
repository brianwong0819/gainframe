/**
 * Counts a screen's reads that have not returned yet and calls `onSettle` the
 * first time none is left. `pending` returns the release for one read; a
 * second call of the same release does nothing. The check waits for a
 * microtask, so a read released in a React commit that also starts the reads
 * of newly mounted children does not settle the screen in between. It settles
 * only while attached: the reads of a screen that goes away are released too.
 */
export function createSettleCounter(onSettle: () => void) {
  let count = 0
  let settled = false
  let attached = false
  let caughtUp: (() => void) | null = null
  const settle = () => {
    settled = true
    onSettle()
  }
  const settleIfIdle = () => {
    if (!attached || count > 0) return
    if (!settled) settle()
    caughtUp?.()
    caughtUp = null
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
    /** For the mount: settles at once when nothing is pending. Returns the detach. */
    attach: (): (() => void) => {
      attached = true
      settleIfIdle()
      return () => {
        attached = false
      }
    },
    /**
     * Settles with reads still pending, and calls `onCaughtUp` once none is left.
     * False when the screen had settled before.
     */
    giveUp: (onCaughtUp: () => void): boolean => {
      if (settled) return false
      caughtUp = onCaughtUp
      settle()
      return true
    },
  }
}
