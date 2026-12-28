'use client'

import { useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useCallback, useState } from 'react'

import { Chevron } from './chevron'
import { hasPreviousPage } from './history-depth'
import { MotionLink, usePressMotion } from './pressable'

// The way back from a page below a tab, at the top of the page. Every such
// page has one (docs/design-system.md, "Navigation"; e2e/layout.spec.ts checks).
// It returns to the page the person came from, wherever that was. `href` and
// `label` name the page above this one, used when the app was opened on this
// page (a deep link, a cold start) and there is no earlier page to return to.
// Its 44 px of tap target reach up into the page's edge, not down over the title,
// which on the plan page is a text field.
export function BackLink({ href, label }: { href: string; label: string }) {
  const t = useTranslations('nav')
  const router = useRouter()
  // The router adds the history entry while it puts the page on the screen: read
  // as the link is attached, after that and before the first paint, or the label
  // changes in view.
  const [hasPrevious, setHasPrevious] = useState(false)
  const readHistory = useCallback((link: HTMLAnchorElement | null) => {
    if (link !== null) setHasPrevious(hasPreviousPage())
  }, [])
  return (
    <MotionLink
      data-pressable
      {...usePressMotion(true)}
      ref={readHistory}
      href={href}
      data-back-link
      onClick={(event) => {
        if (!hasPreviousPage()) return
        event.preventDefault()
        router.back()
      }}
      className="-mt-12 flex items-center gap-4 self-start pt-20 pb-8 text-label text-ink-2"
    >
      <Chevron direction="left" />
      {hasPrevious ? t('back') : label}
    </MotionLink>
  )
}
