'use client'

import { useTranslations } from 'next-intl'

import { CoachScreen } from '@/features/coach/coach-screen'
import { BackLink } from '@/ui/back-link'

// The coach, below Today (M6-04).
export default function CoachPage() {
  const tToday = useTranslations('today')
  return (
    <main className="fill-screen flex flex-col gap-20">
      <BackLink href="/" label={tToday('title')} />
      <CoachScreen />
    </main>
  )
}
