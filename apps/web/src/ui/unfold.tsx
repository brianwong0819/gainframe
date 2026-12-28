'use client'

import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import type { ReactNode } from 'react'

import { fade, instant, reducedFade, std } from './motion'

/**
 * What a part does as it opens or closes in place: its height follows `std` and
 * it fades, so what stands below glides instead of jumping. Nothing else
 * animates a height ("Motion" in docs/design-system.md). It is clipped only on
 * the way, so that at rest nothing cuts off a focus ring: `overflow` stands in the
 * target too, since Motion 15.0.3 does not write a `transitionEnd` value it was not
 * already animating. With Reduce Motion it has its height from the first frame, so
 * its rows can be reached at once.
 */
function useUnfoldMotion() {
  const reduced = useReducedMotion() ?? false
  const moving = { height: std, opacity: fade }
  const closed = { height: 0, opacity: 0, overflow: 'hidden' }
  return {
    initial: reduced ? { height: 'auto', opacity: 0 } : closed,
    animate: {
      height: 'auto',
      opacity: 1,
      overflow: 'hidden',
      transitionEnd: { overflow: 'visible' },
    },
    exit: { ...closed, pointerEvents: 'none', transition: reduced ? instant : moving },
    transition: reduced ? { height: instant, opacity: reducedFade } : moving,
  } as const
}

/**
 * Content that a tap opens and closes in place. Open when it mounts, it is there
 * at once: only a change is seen. A gap to the content around it is padding
 * inside `children`, or the gap would jump. In a parent with a `gap`, `className`
 * takes that gap back with a negative margin.
 */
export function Unfold({
  open,
  className,
  children,
}: {
  open: boolean
  className?: string
  children: ReactNode
}) {
  const unfold = useUnfoldMotion()
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div {...unfold} className={className}>
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** The rows of a list, each an <UnfoldRow>: one added later opens, one removed closes. */
export function UnfoldRows({ children }: { children: ReactNode }) {
  return <AnimatePresence initial={false}>{children}</AnimatePresence>
}

/**
 * A list item in <UnfoldRows>. The space between rows is padding inside
 * `children`; `className` is for the line between them.
 */
export function UnfoldRow({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <motion.li {...useUnfoldMotion()} className={className}>
      {children}
    </motion.li>
  )
}
