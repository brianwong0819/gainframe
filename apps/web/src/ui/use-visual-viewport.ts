import { type RefObject, useEffect } from 'react'

/**
 * iOS shows the keyboard over the page without resizing the layout viewport,
 * so an element sized to it keeps its bottom under the keyboard. While
 * `active`, this sets `--viewport-top`, `--viewport-height` and
 * `--viewport-below` (the height hidden below the visual viewport) on the
 * element from `window.visualViewport`, which the keyboard does shrink, so a
 * fixed element can follow it (L-035, L-067). The values stay after it ends,
 * so a closing sheet does not jump during its exit.
 */
export function useVisualViewport(target: RefObject<HTMLElement | null>, active = true) {
  useEffect(() => {
    const element = target.current
    const viewport = window.visualViewport
    if (!active || !element || !viewport) return
    const follow = () => {
      const below = document.documentElement.clientHeight - viewport.offsetTop - viewport.height
      element.style.setProperty('--viewport-top', `${String(viewport.offsetTop)}px`)
      element.style.setProperty('--viewport-height', `${String(viewport.height)}px`)
      element.style.setProperty('--viewport-below', `${String(Math.max(0, below))}px`)
    }
    follow()
    viewport.addEventListener('resize', follow)
    viewport.addEventListener('scroll', follow)
    return () => {
      viewport.removeEventListener('resize', follow)
      viewport.removeEventListener('scroll', follow)
    }
  }, [target, active])
}
