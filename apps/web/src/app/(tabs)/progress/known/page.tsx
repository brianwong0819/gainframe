'use client'

import { useTranslations } from 'next-intl'

import { KnownScreen } from '@/features/known/known-screen'
import { PageHeader } from '@/ui/page-header'

export default function KnownPage() {
  const t = useTranslations('known')
  const tProgress = useTranslations('progress')
  return (
    <main className="flex flex-col gap-20">
      <PageHeader back={{ href: '/progress', label: tProgress('title') }} title={t('title')} />
      <KnownScreen />
    </main>
  )
}
