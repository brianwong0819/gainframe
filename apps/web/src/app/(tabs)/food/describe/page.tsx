'use client'

import { useTranslations } from 'next-intl'

import { TextEstimate } from '@/features/food/text-estimate'
import { dayHash, useLogDay } from '@/features/food/log-day'
import { BackLink } from '@/ui/back-link'

export default function TextEstimatePage() {
  const logDay = useLogDay()
  const t = useTranslations('manual')
  return (
    <main className="flex flex-col gap-20">
      <BackLink href={`/food/add${dayHash(logDay)}`} label={t('title')} />
      <TextEstimate />
    </main>
  )
}
