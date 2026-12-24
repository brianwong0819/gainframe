'use client'

import { useTranslations } from 'next-intl'

import { ProgressionSetting } from '@/features/settings/progression-setting'
import { WeightSteps } from '@/features/settings/weight-steps'
import { PageHeader } from '@/ui/page-header'

export default function WeightStepsPage() {
  const t = useTranslations('settings')
  const tSteps = useTranslations('weightSteps')
  return (
    <main className="flex flex-col gap-20">
      <PageHeader
        back={{ href: '/settings', label: t('title') }}
        title={tSteps('title')}
        line={tSteps('hint')}
      />
      <WeightSteps />
      <ProgressionSetting />
    </main>
  )
}
