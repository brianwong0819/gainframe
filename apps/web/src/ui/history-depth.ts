import { z } from 'zod'

const stateSchema = z.record(z.string(), z.unknown())

// A key of our own inside each history entry's state, so Next's own state
// fields stay untouched.
const KEY = 'gainframeDepth'

function depthOf(state: unknown): number {
  const parsed = z.object({ [KEY]: z.number().int().nonnegative() }).safeParse(state)
  return parsed.success ? parsed.data[KEY] : 0
}

/**
 * Numbers every history entry the app creates: a push is one deeper than the
 * entry it leaves, a replace keeps its entry's depth, and the entry the app
 * opened on (a deep link, a cold start) is 0. Depth survives a reload, because
 * it lives in the entry's state. Call once, before Next's router starts.
 */
export function trackHistoryDepth(): void {
  const pushState = window.history.pushState.bind(window.history)
  const replaceState = window.history.replaceState.bind(window.history)
  const stamp = (state: unknown, depth: number): Record<string, unknown> => {
    const fields = stateSchema.safeParse(state)
    return { ...(fields.success ? fields.data : {}), [KEY]: depth }
  }
  window.history.pushState = function (state, unused, url) {
    pushState(stamp(state, depthOf(window.history.state) + 1), unused, url)
  }
  window.history.replaceState = function (state, unused, url) {
    replaceState(stamp(state, depthOf(window.history.state)), unused, url)
  }
}

/** True when the page before this one is a page of the app. */
export function hasPreviousPage(): boolean {
  return depthOf(window.history.state) > 0
}
