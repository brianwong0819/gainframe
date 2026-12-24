'use client'

import { useTranslations } from 'next-intl'

import { HistoryList } from '@/features/history/history-list'
import { PageHeader } from '@/ui/page-header'

export default function HistoryPage() {
  const t = useTranslations('history')
  const tWorkout = useTranslations('workout')
  return (
    <main className="flex flex-col gap-20">
      <PageHeader back={{ href: '/workout', label: tWorkout('title') }} title={t('title')} />
      <HistoryList />
    </main>
  )
}
