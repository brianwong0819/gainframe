import { useReducedMotion } from 'motion/react'
import { useEffect } from 'react'

export interface Span {
  top: number
  bottom: number
}

/**
 * How far to scroll so the selected set's row shows between the two edges;
 * 0 while it does. As much of its exercise card comes along as fits, heading
 * first, so the row is not shown without the exercise it belongs to.
 */
export function scrollToShow(row: Span, card: Span, view: Span): number {
  if (row.top >= view.top && row.bottom <= view.bottom) return 0
  const headingAtTop = card.top - view.top
  if (row.bottom > view.bottom) {
    const wholeCard = Math.min(card.bottom - view.bottom, headingAtTop)
    return Math.max(wholeCard, row.bottom - view.bottom)
  }
  const fits = row.bottom - headingAtTop <= view.bottom
  return fits ? headingAtTop : row.top - view.top
}

// Space left between the row and the dock it stops above.
const GAP = 8

/**
 * Scrolls the page when another set becomes the selected one, or another
 * exercise opens, and the set's row is off the screen or under the set panel,
 * as when the next exercise starts. A finished exercise opened to correct it
 * has no selected set, so its last row is brought into view.
 */
export function useSetInView(setId: string | null, openId: string | null) {
  const reduce = useReducedMotion() === true
  useEffect(() => {
    if (openId === null) return
    const row =
      document.querySelector('[data-selected-set]') ??
      [...document.querySelectorAll(`[data-block="${openId}"] li`)].at(-1)
    const card = row?.closest('section')
    const main = row?.closest('main')
    const dock = document.querySelector('.dock-panel')?.closest('.screen-dock-band')
    if (!row || !card || !main || !dock) return
    const by = scrollToShow(row.getBoundingClientRect(), card.getBoundingClientRect(), {
      top: parseFloat(getComputedStyle(main).paddingTop),
      bottom: dock.getBoundingClientRect().top - GAP,
    })
    if (by !== 0) window.scrollBy({ top: by, behavior: reduce ? 'auto' : 'smooth' })
  }, [setId, openId, reduce])
}
