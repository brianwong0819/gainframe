'use client'

import { useTranslations } from 'next-intl'

import { PlanList } from '@/features/plans/plan-list'
import { PageHeader } from '@/ui/page-header'

export default function PlansPage() {
  const t = useTranslations('plans')
  const tWorkout = useTranslations('workout')
  return (
    <main className="flex flex-col gap-20">
      <PageHeader back={{ href: '/workout', label: tWorkout('title') }} title={t('title')} />
      <PlanList />
    </main>
  )
}
