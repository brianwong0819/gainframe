'use client'

import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import type { ReactNode } from 'react'

import { fade, instant } from './motion'

/**
 * Content that changes as a whole, such as a chart over another range: the new
 * one fades in over the old one as that fades out, in the same place, so the
 * place is never empty. `id` names what is shown. The first one is there at once.
 */
export function CrossFade({
  id,
  className = '',
  children,
}: {
  id: string
  className?: string
  children: ReactNode
}) {
  const reduced = useReducedMotion() ?? false
  return (
    <div className={`grid ${className}`}>
      <AnimatePresence initial={false}>
        <motion.div
          key={id}
          className="col-start-1 row-start-1 min-w-0"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, pointerEvents: 'none', transition: reduced ? instant : fade }}
          transition={fade}
        >
          {children}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}
