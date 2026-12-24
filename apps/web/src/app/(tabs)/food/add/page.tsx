'use client'

import { useTranslations } from 'next-intl'

import { ManualEntry } from '@/features/food/manual-entry'
import { dayHash, useLogDay } from '@/features/food/log-day'
import { BackLink } from '@/ui/back-link'

export default function ManualEntryPage() {
  const logDay = useLogDay()
  const t = useTranslations('food')
  return (
    <main className="screen-fill flex flex-col gap-8">
      <BackLink href={`/food${dayHash(logDay)}`} label={t('title')} />
      <ManualEntry />
    </main>
  )
}
