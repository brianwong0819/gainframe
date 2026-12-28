import { useState } from 'react'
import { z } from 'zod'

import { barePath } from './bare-path'
import { useHydrated } from './use-hydrated'

// Keys of our own inside the history entry's state, beside Next's fields.
const PLACE = 'gainframePlace'
const OPENED = 'gainframeOpened'
const VIEW = 'gainframeView'

const placeSchema = z.object({
  path: z.string(),
  /** How far the window was scrolled. */
  scrolled: z.number(),
  /** The tapped link and the height of its middle on the screen, which a press does not move. */
  link: z.object({ href: z.string(), middle: z.number() }).nullable(),
})
const stateSchema = z.record(z.string(), z.unknown())

/** Where a page stood when another one was opened from it. */
export type Place = z.infer<typeof placeSchema>

function keepInEntry(key: string, value: unknown): void {
  const state = stateSchema.safeParse(window.history.state)
  window.history.replaceState({ ...(state.success ? state.data : {}), [key]: value }, '')
}

const middleOf = (element: Element): number => {
  const { top, height } = element.getBoundingClientRect()
  return top + height / 2
}

// The link of the last tap; null after a tap on anything else.
let tapped: Element | null = null

/**
 * Keeps the page's place in its history entry, so going back to that entry
 * finds it and a new visit to the page, which is a new entry, does not.
 */
export function keepPlace(): void {
  // A link of the tab bar or of a sheet does not stand on the page.
  const onPage = tapped?.closest('main, dialog')?.matches('main') === true
  const href = onPage ? tapped?.getAttribute('href') : null
  const place: Place = {
    path: barePath(window.location.pathname),
    scrolled: window.scrollY,
    link: tapped !== null && typeof href === 'string' ? { href, middle: middleOf(tapped) } : null,
  }
  keepInEntry(PLACE, place)
}

/** Keeps the place at every tap on a link; `useOpenPage` does it for a button. Call once. */
export function trackPlaces(): void {
  document.addEventListener(
    'click',
    ({ target }) => {
      tapped = target instanceof Element ? target.closest('a[href]') : null
      if (tapped !== null) keepPlace()
    },
    true,
  )
}

/**
 * The place to return to on the page at `path`, or null when it opens at its
 * top. The path is compared because Next writes the history entry of a link
 * only after the new page is in the document: until then the entry is still the
 * one of the page being left.
 */
export function keptPlace(path: string): Place | null {
  const state = z.object({ [PLACE]: placeSchema }).safeParse(window.history.state)
  const place = state.success ? state.data[PLACE] : undefined
  return place?.path === path && place.scrolled > 0 ? place : null
}

/** `keptPlace` as it was when the page opened; null when the app itself was opened on it. */
export function useKeptPlace(path: string): Place | null {
  const hydrated = useHydrated()
  const [place] = useState(() => (hydrated ? keptPlace(path) : null))
  return place
}

/**
 * Scrolls the window so that the link that was tapped stands where it stood,
 * also when the content above it has changed; without it, as far as it was
 * scrolled. Of several links to one page it takes the nearest.
 */
export function returnTo({ scrolled, link }: Place, screen: Element): void {
  const moves = [...screen.querySelectorAll('a')]
    .filter((other) => other.getAttribute('href') === link?.href)
    .map((other) => window.scrollY + middleOf(other) - scrolled - (link?.middle ?? 0))
  const move = moves.toSorted((a, b) => Math.abs(a) - Math.abs(b))[0] ?? 0
  window.scrollTo(0, scrolled + move)
}

/**
 * Whether the list called `name` was opened, kept in the history entry too: it
 * is open again on the way back to its page, and folded on a new visit.
 */
export function useKeptOpen(name: string): [open: boolean, show: () => void] {
  const [open, setOpen] = useState(() => {
    if (typeof window === 'undefined') return false
    const state = z.object({ [OPENED]: z.string() }).safeParse(window.history.state)
    return state.success && state.data[OPENED] === name
  })
  const show = () => {
    keepInEntry(OPENED, name)
    setOpen(true)
  }
  return [open, show]
}

/**
 * Keeps what the page shows, such as a search and its filters, in its history
 * entry. Call it before another page can be opened; browsers limit how often an
 * entry may be written, so not on every keystroke.
 */
export function keepView(view: unknown): void {
  keepInEntry(VIEW, { path: barePath(window.location.pathname), view })
}

/**
 * What `keepView` stored for the page at `path`, read when the page opens: going
 * back to the entry finds it and a new visit does not. The path is compared for
 * the reason given at `keptPlace`.
 */
export function useKeptView<View>(path: string, schema: z.ZodType<View>): View | null {
  const hydrated = useHydrated()
  const [view] = useState(() => {
    if (!hydrated) return null
    const state = z
      .object({ [VIEW]: z.object({ path: z.literal(path), view: schema }) })
      .safeParse(window.history.state)
    return state.success ? (state.data[VIEW].view ?? null) : null
  })
  return view
}
