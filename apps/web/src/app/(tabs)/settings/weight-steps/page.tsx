'use client'

import { useTranslations } from 'next-intl'

import { WeightSteps } from '@/features/settings/weight-steps'
import { BackLink } from '@/ui/back-link'

export default function WeightStepsPage() {
  const t = useTranslations('settings')
  const tSteps = useTranslations('weightSteps')
  return (
    <main className="flex flex-col gap-20">
      <header className="flex flex-col gap-8">
        <BackLink href="/settings" label={t('title')} />
        <h1 className="text-title">{tSteps('title')}</h1>
      </header>
      <WeightSteps />
    </main>
  )
}
