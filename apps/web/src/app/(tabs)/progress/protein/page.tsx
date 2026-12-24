'use client'

import { useTranslations } from 'next-intl'

import { ProteinProgress } from '@/features/progress/protein-progress'
import { PageHeader } from '@/ui/page-header'

export default function ProteinPage() {
  const t = useTranslations('progress.protein')
  const tProgress = useTranslations('progress')
  return (
    <main className="flex flex-col gap-20">
      <PageHeader back={{ href: '/progress', label: tProgress('title') }} title={t('title')} />
      <ProteinProgress />
    </main>
  )
}
