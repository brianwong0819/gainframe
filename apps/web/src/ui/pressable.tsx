'use client'

import { motion, useReducedMotion } from 'motion/react'
import type { HTMLMotionProps } from 'motion/react'
import Link from 'next/link'
import type { ComponentProps } from 'react'

import { instant, pop, press, PRESS_SCALE, reducedFade } from './motion'
import { useHydrated } from './use-hydrated'
import { useOpenPage } from './use-open-page'

/**
 * Scale to 0.96 on press and spring back with `pop`; with Reduce Motion, dim
 * instead. A control that opens a page is back at rest at once.
 */
export function usePressMotion(opensPage: boolean) {
  const reduced = useReducedMotion() ?? false
  return {
    whileTap: reduced
      ? { opacity: 0.6, transition: reducedFade }
      : { scale: PRESS_SCALE, transition: press },
    transition: opensPage ? instant : reduced ? reducedFade : pop,
  }
}

type PressableProps = Omit<HTMLMotionProps<'button'>, 'whileTap' | 'transition'> & {
  /** The tap opens a page with `useOpenPage`. */
  opensPage?: boolean
}

/**
 * The one way to make something pressable. In the prerendered page it is
 * disabled until React has attached its handler, since a tap before that would
 * be lost (L-100). `data-hydrating` keeps the `disabled:` classes off it
 * meanwhile (globals.css), so nothing flashes when it becomes usable.
 */
export function Pressable({
  type = 'button',
  disabled = false,
  opensPage = false,
  ...props
}: PressableProps) {
  const hydrating = !useHydrated()
  return (
    <motion.button
      type={type}
      data-pressable
      {...usePressMotion(opensPage)}
      {...props}
      disabled={disabled || hydrating}
      data-hydrating={hydrating && !disabled ? '' : undefined}
    />
  )
}

/** For a link with a navigation of its own, such as the back link; others are <PressableLink>. */
export const MotionLink = motion.create(Link)

type PressableLinkProps = Omit<
  ComponentProps<typeof MotionLink>,
  'href' | 'whileTap' | 'transition' | 'onNavigate' | 'replace' | 'scroll'
> & { href: string }

/** A link with the same press feel as <Pressable>, for navigation such as tabs. */
export function PressableLink({ href, ...props }: PressableLinkProps) {
  const openPage = useOpenPage()
  return (
    <MotionLink
      data-pressable
      {...usePressMotion(true)}
      {...props}
      href={href}
      onNavigate={(event) => {
        event.preventDefault()
        openPage(href)
      }}
    />
  )
}
