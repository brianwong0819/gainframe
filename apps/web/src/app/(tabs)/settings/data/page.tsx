'use client'

import { useTranslations } from 'next-intl'

import { ClearData } from '@/features/settings/clear-data'
import { ExportData } from '@/features/settings/export-data'
import { BackLink } from '@/ui/back-link'

export default function DataPage() {
  const t = useTranslations('settings')
  return (
    <main className="flex flex-col gap-20">
      <header className="flex flex-col gap-8">
        <BackLink href="/settings" label={t('title')} />
        <h1 className="text-title">{t('dataBackup')}</h1>
      </header>
      <ExportData />
      <ClearData />
    </main>
  )
}
