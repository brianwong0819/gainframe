'use client'

import { useTranslations } from 'next-intl'

import { cardRowClass, CardRowContent } from '@/ui/card-row'
import { PressableLink } from '@/ui/pressable'

// The row on Today that opens the Progress page.
export function ProgressRow() {
  const t = useTranslations('progress')
  return (
    <PressableLink href="/progress" className={cardRowClass}>
      <CardRowContent title={t('title')}>
        <span className="text-label text-ink-2">{t('rowHint')}</span>
      </CardRowContent>
    </PressableLink>
  )
}
