'use client'

import { useRouter } from 'next/navigation'
import { useCallback } from 'react'

import { keepPlace } from './place'

// Longer than a press takes to spring back (`pop`): a page opens after this
// many frames even if a control still moves.
const MAX_FRAMES = 24

/** Whether a control has its normal look, with no press or release running. */
function isAtRest(control: HTMLElement): boolean {
  let moving = false
  for (const running of control.getAnimations()) {
    if (running instanceof CSSTransition) {
      // With Reduce Motion every change of opacity also fades by CSS (globals.css).
      if (running.transitionProperty !== 'opacity') continue
      running.finish()
      moving = true
    } else if (!(running instanceof CSSAnimation)) {
      moving = true
    }
  }
  // Motion writes the pressed look inline, also while an animation runs over it.
  const { transform, opacity } = control.style
  return !moving && ['', 'none'].includes(transform) && ['', '1'].includes(opacity)
}

const allAtRest = (): boolean =>
  // `filter`, not `every`: each control's fade has to be ended.
  [...document.querySelectorAll<HTMLElement>('[data-pressable]')].filter(
    (control) => !isAtRest(control),
  ).length === 0

/** Runs `open` once two frames in a row found every control at rest, so the screen shows it. */
function whenAtRest(open: () => void): void {
  let frames = 0
  let atRestBefore = false
  const frame = () => {
    frames += 1
    const atRest = allAtRest()
    if ((atRest && atRestBefore) || frames >= MAX_FRAMES) {
      open()
      return
    }
    atRestBefore = atRest
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}

/**
 * The one way to open a page from code (`router.push` is a lint error). iOS
 * keeps a picture of the page being left and shows it while the user swipes
 * back, so the tapped control must be back at rest before the page opens, or
 * it looks pressed on the way back (L-118). Give the button `opensPage`, or the
 * page waits for its spring.
 */
export function useOpenPage(): (href: string) => void {
  const appRouter = useRouter()
  return useCallback(
    (href) => {
      keepPlace()
      whenAtRest(() => {
        appRouter.push(href)
      })
    },
    [appRouter],
  )
}
