// Values that follow the database, as Dexie's `liveQuery` returns them.
export interface LiveSource<T> {
  subscribe(observer: { next: (value: T) => void; error: (reason: unknown) => void }): {
    unsubscribe: () => void
  }
}

// iOS aborts the open IndexedDB transaction when it suspends the app, and the
// next request on it fails with "Attempt to … without an in-progress
// transaction" (https://bugs.webkit.org/show_bug.cgi?id=202705). The name is
// `UnknownError`, which WebKit also uses for real faults, so the text decides.
const wasInterrupted = (reason: unknown) =>
  reason instanceof Error && reason.message.includes('without an in-progress transaction')

/**
 * The source, read again when iOS interrupted the read: a new subscription
 * opens a new transaction. Once only, until a value arrives; a second
 * interruption in a row and every other failure reach the observer.
 */
export function readAgainOnce<T>(source: LiveSource<T>): LiveSource<T> {
  return {
    subscribe({ next, error }) {
      let mayReadAgain = true
      const read = () =>
        source.subscribe({
          next: (value) => {
            mayReadAgain = true
            next(value)
          },
          error: (reason) => {
            if (!mayReadAgain || !wasInterrupted(reason)) {
              error(reason)
              return
            }
            mayReadAgain = false
            subscription.unsubscribe()
            subscription = read()
          },
        })
      let subscription = read()
      return {
        unsubscribe: () => {
          subscription.unsubscribe()
        },
      }
    },
  }
}
