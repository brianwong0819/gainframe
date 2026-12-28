'use client'

import { useTranslations } from 'next-intl'

import { PressableLink } from '@/ui/pressable'

// Exported as 404.html, which the CloudFront route function serves for unknown paths.
export default function NotFound() {
  const t = useTranslations('notFound')
  return (
    <main className="flex flex-col gap-20">
      <h1 className="text-title">{t('title')}</h1>
      <PressableLink href="/" className="self-start py-12 text-body text-accent">
        {t('back')}
      </PressableLink>
    </main>
  )
}
