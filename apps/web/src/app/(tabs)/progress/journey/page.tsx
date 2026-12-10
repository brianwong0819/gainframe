'use client'

import { useTranslations } from 'next-intl'

import { JourneyScreen } from '@/features/journey/journey-screen'
import { BackLink } from '@/ui/back-link'

export default function JourneyPage() {
  const t = useTranslations('journey')
  const tProgress = useTranslations('progress')
  return (
    <main className="flex flex-col gap-20">
      <header className="flex flex-col gap-8">
        <BackLink href="/progress" label={tProgress('title')} />
        <h1 className="text-title">{t('title')}</h1>
      </header>
      <JourneyScreen />
    </main>
  )
}
