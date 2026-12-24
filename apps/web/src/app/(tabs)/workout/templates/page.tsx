'use client'

import { useTranslations } from 'next-intl'

import { TemplateLibrary } from '@/features/plans/template-library'
import { PageHeader } from '@/ui/page-header'

export default function TemplatesPage() {
  const t = useTranslations('templates')
  const tPlans = useTranslations('plans')
  return (
    <main className="flex flex-col gap-20">
      <PageHeader
        back={{ href: '/workout/plans', label: tPlans('title') }}
        title={t('title')}
        line={t('intro')}
      />
      <TemplateLibrary />
    </main>
  )
}
