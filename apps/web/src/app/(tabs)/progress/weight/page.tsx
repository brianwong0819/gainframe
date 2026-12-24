'use client'

import { useTranslations } from 'next-intl'

import { WeightProgress } from '@/features/progress/weight-progress'
import { PageHeader } from '@/ui/page-header'

export default function WeightPage() {
  const t = useTranslations('progress.weight')
  const tProgress = useTranslations('progress')
  return (
    <main className="flex flex-col gap-20">
      <PageHeader back={{ href: '/progress', label: tProgress('title') }} title={t('title')} />
      <WeightProgress />
    </main>
  )
}
