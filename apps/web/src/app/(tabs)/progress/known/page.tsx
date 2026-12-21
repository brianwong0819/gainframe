'use client'

import { useTranslations } from 'next-intl'

import { KnownScreen } from '@/features/known/known-screen'
import { BackLink } from '@/ui/back-link'

export default function KnownPage() {
  const t = useTranslations('known')
  const tJourney = useTranslations('journey')
  return (
    <main className="flex flex-col gap-20">
      <header className="flex flex-col gap-8">
        <BackLink href="/progress/journey" label={tJourney('title')} />
        <h1 className="text-title">{t('title')}</h1>
      </header>
      <KnownScreen />
    </main>
  )
}
