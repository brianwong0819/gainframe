'use client'

import { useTranslations } from 'next-intl'

import { JourneyScreen } from '@/features/journey/journey-screen'
import { PageHeader } from '@/ui/page-header'

export default function JourneyPage() {
  const t = useTranslations('journey')
  const tProgress = useTranslations('progress')
  return (
    <main className="flex flex-col gap-20">
      <PageHeader back={{ href: '/progress', label: tProgress('title') }} title={t('title')} />
      <JourneyScreen />
    </main>
  )
}
