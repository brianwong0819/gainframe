'use client'

import { useRouter } from 'next/navigation'
import { useCallback } from 'react'

// Longer than a press takes to spring back (`pop`), so nothing jumps when the
// controls that stay on the screen, such as the tabs, get their motion back.
const PRESS_OVER_MS = 500

let pressOver: number | undefined

/** Shows every control at rest at once (`data-opening-page` in globals.css) and runs `open` when the screen shows it. */
function withControlsAtRest(open: () => void): void {
  const root = document.documentElement
  root.dataset.openingPage = ''
  window.clearTimeout(pressOver)
  pressOver = window.setTimeout(() => {
    delete root.dataset.openingPage
  }, PRESS_OVER_MS)
  // The first frame paints the change; the second starts after it was painted.
  requestAnimationFrame(() => {
    requestAnimationFrame(open)
  })
}

/**
 * The one way to open a page from code (`router.push` is a lint error). iOS
 * keeps a picture of the page being left and shows it while the user swipes
 * back, so the tapped control must be back at rest before the page opens, or
 * it looks pressed on the way back (L-117).
 */
export function useOpenPage(): (href: string) => void {
  const appRouter = useRouter()
  return useCallback(
    (href) => {
      withControlsAtRest(() => {
        appRouter.push(href)
      })
    },
    [appRouter],
  )
}
