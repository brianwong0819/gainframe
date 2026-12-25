'use client'

import { useTranslations } from 'next-intl'

import { ClearData } from '@/features/settings/clear-data'
import { ExportData } from '@/features/settings/export-data'
import { PageHeader } from '@/ui/page-header'
import { SettleGate } from '@/ui/settle-gate'

export default function DataPage() {
  const t = useTranslations('settings')
  return (
    <main className="flex flex-col gap-20">
      <PageHeader back={{ href: '/settings', label: t('title') }} title={t('dataBackup')} />
      <SettleGate>
        <ExportData />
        <ClearData />
      </SettleGate>
    </main>
  )
}
