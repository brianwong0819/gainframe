'use client'

import { useTranslations } from 'next-intl'
import { useRef } from 'react'

import { CoachScreen } from '@/features/coach/coach-screen'
import { BackLink } from '@/ui/back-link'
import { useVisualViewport } from '@/ui/use-visual-viewport'

// The coach, below Today (M6-04). The page follows the visual viewport, so the
// keyboard shortens it instead of covering its field (L-067).
export default function CoachPage() {
  const tToday = useTranslations('today')
  const screen = useRef<HTMLElement>(null)
  useVisualViewport(screen)
  return (
    <main ref={screen} className="viewport-screen">
      <CoachScreen back={<BackLink href="/" label={tToday('title')} />} />
    </main>
  )
}
