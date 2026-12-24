'use client'

import { useTranslations } from 'next-intl'

import { ActiveWorkout, useActiveWorkout } from '@/features/workout/active-workout'
import { PageHeader } from '@/ui/page-header'

// The workout in progress, below the Workout tab; it brings its own header
// (`SessionHeader`). Leaving keeps it in progress; the Workout tab then offers
// to continue it.
export default function WorkoutSessionPage() {
  const t = useTranslations('workout')
  const active = useActiveWorkout()
  return (
    <main className="flex flex-col gap-20 [overflow-anchor:none]">
      {!active && <PageHeader back={{ href: '/workout', label: t('title') }} title={t('active')} />}
      {active && <ActiveWorkout state={active} />}
      {active === null && <p className="text-body text-ink-2">{t('noneActive')}</p>}
    </main>
  )
}
