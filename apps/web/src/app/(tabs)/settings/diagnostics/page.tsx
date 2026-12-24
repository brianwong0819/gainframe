'use client'

import { useTranslations } from 'next-intl'

import { Diagnostics } from '@/features/settings/diagnostics'
import { PageHeader } from '@/ui/page-header'

export default function DiagnosticsPage() {
  const t = useTranslations('settings')
  return (
    <main className="flex flex-col gap-20">
      <PageHeader back={{ href: '/settings', label: t('title') }} title={t('diagnostics')} />
      <Diagnostics />
    </main>
  )
}
