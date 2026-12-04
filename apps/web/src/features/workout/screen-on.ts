// The screen wake lock while a workout is in progress (ADR-0005, layer 1). It
// holds on every screen of the app, not only the workout, so a set can be
// logged after checking Today or Food mid-workout without unlocking the phone.
// iOS releases the lock whenever the page is hidden, and may refuse a request
// made outside a user gesture, so it is requested again on each return to the
// page and on each tap until one succeeds.

let wakeLock: WakeLockSentinel | null = null
let requesting = false
// A workout is in progress; a lock granted after it ended is released at once.
let wanted = false

function keepScreenOn(): void {
  if (!('wakeLock' in navigator) || requesting) return
  if (wakeLock !== null && !wakeLock.released) return
  requesting = true
  navigator.wakeLock.request('screen').then(
    (lock) => {
      requesting = false
      if (wanted) wakeLock = lock
      else void lock.release()
    },
    () => {
      // Refused (page hidden, no user gesture, Low Power Mode); the next tap tries again.
      requesting = false
    },
  )
}

// Holds the lock from now until the returned cleanup runs.
export function watchScreenOn(): () => void {
  const onVisible = () => {
    if (document.visibilityState === 'visible') keepScreenOn()
  }
  const onTap = () => {
    keepScreenOn()
  }
  wanted = true
  keepScreenOn()
  document.addEventListener('visibilitychange', onVisible)
  document.addEventListener('touchend', onTap, { capture: true, passive: true })
  return () => {
    document.removeEventListener('visibilitychange', onVisible)
    document.removeEventListener('touchend', onTap, { capture: true })
    wanted = false
    void wakeLock?.release()
    wakeLock = null
  }
}
