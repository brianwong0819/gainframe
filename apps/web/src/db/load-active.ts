import { Dexie } from 'dexie'
import { IDBFactory } from 'fake-indexeddb'

import type { ActiveWorkoutState } from './workout-session-active'
import type { WorkoutSession } from './workout-session'

// Dexie runs live queries only where a global IndexedDB exists, whatever its
// databases use; Node has none.
Dexie.dependencies.indexedDB = new IDBFactory()

// For tests: the active workout as the screen first gets it.
export function loadActive(session: WorkoutSession): Promise<ActiveWorkoutState | null> {
  return new Promise((resolve, reject) => {
    const subscription = session.active.subscribe({
      next: (state) => {
        subscription.unsubscribe()
        resolve(state)
      },
      error: reject,
    })
  })
}
