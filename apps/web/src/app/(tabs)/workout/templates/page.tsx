'use client'

import { useTranslations } from 'next-intl'

import { TemplateLibrary } from '@/features/plans/template-library'
import { BackLink } from '@/ui/back-link'

export default function TemplatesPage() {
  const t = useTranslations('templates')
  const tPlans = useTranslations('plans')
  return (
    <main className="flex flex-col gap-20">
      <header className="flex flex-col gap-8">
        <BackLink href="/workout/plans" label={tPlans('title')} />
        <h1 className="text-title">{t('title')}</h1>
        <p className="text-body text-ink-2">{t('intro')}</p>
      </header>
      <TemplateLibrary />
    </main>
  )
}
