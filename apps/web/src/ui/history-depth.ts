import { z } from 'zod'

import { barePath } from './bare-path'

const stateSchema = z.record(z.string(), z.unknown())

// A key of our own inside each history entry's state, so Next's own state
// fields stay untouched.
const KEY = 'gainframeDepth'

function depthOf(state: unknown): number {
  const parsed = z.object({ [KEY]: z.number().int().nonnegative() }).safeParse(state)
  return parsed.success ? parsed.data[KEY] : 0
}

// Whether the app itself asked for the step back that is about to come, and
// the path the last step led to when the app had not asked for it.
let askedBack = false
let browserStepTo: string | null = null

/**
 * Numbers every history entry the app creates: a push is one deeper than the
 * entry it leaves, a replace keeps its entry's depth, and the entry the app
 * opened on (a deep link, a cold start) is 0. Depth survives a reload, because
 * it lives in the entry's state. Also notes who asked for each step back
 * (`reachedByBrowser`). Call once, before Next's router starts.
 */
export function trackHistoryDepth(): void {
  const pushState = window.history.pushState.bind(window.history)
  const replaceState = window.history.replaceState.bind(window.history)
  const stamp = (state: unknown, depth: number): Record<string, unknown> => {
    const fields = stateSchema.safeParse(state)
    return { ...(fields.success ? fields.data : {}), [KEY]: depth }
  }
  const back = window.history.back.bind(window.history)
  window.history.back = function () {
    askedBack = true
    back()
  }
  window.addEventListener('popstate', () => {
    browserStepTo = askedBack ? null : window.location.pathname
    askedBack = false
  })
  window.history.pushState = function (state, unused, url) {
    browserStepTo = null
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

/**
 * True when the browser's own back or forward opens the page at `path`: a swipe
 * from the edge on the iPhone, or a browser button. A link of the app that goes
 * back (`router.back()`) is not one. It takes the path because Next writes the
 * history entry of a link only after the new page is in the document, so until
 * then the last step may be one to the page being left.
 */
export function reachedByBrowser(path: string): boolean {
  return browserStepTo !== null && barePath(browserStepTo) === path
}
