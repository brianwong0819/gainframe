'use client'

import { useTranslations } from 'next-intl'

import { PastReports } from '@/features/progress/past-reports'
import { PageHeader } from '@/ui/page-header'

export default function ReportsPage() {
  const t = useTranslations('reports')
  const tProgress = useTranslations('progress')
  return (
    <main className="flex flex-col gap-20">
      <PageHeader back={{ href: '/progress', label: tProgress('title') }} title={t('title')} />
      <PastReports />
    </main>
  )
}
