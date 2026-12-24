import { z } from 'zod'

// A key of our own inside the history entry's state, beside Next's fields.
const KEY = 'gainframePlace'

const placeSchema = z.object({ workoutId: z.string(), top: z.number() })
const stateSchema = z.record(z.string(), z.unknown())

/** The card a workout was opened from, and its distance from the top of the screen. */
export type Place = z.infer<typeof placeSchema>

/**
 * Keeps the place in the current history entry, so going back to that entry
 * finds it and a new visit to the page, which is a new entry, does not.
 */
export function keepPlace(place: Place): void {
  const state = stateSchema.safeParse(window.history.state)
  window.history.replaceState({ ...(state.success ? state.data : {}), [KEY]: place }, '')
}

/** The place kept in the current history entry, if any. */
export function keptPlace(): Place | null {
  const state = z.object({ [KEY]: placeSchema }).safeParse(window.history.state)
  return state.success ? state.data[KEY] : null
}
