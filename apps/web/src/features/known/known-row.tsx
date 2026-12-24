'use client'

import { useTranslations } from 'next-intl'

import { cardRowClass, CardRowContent } from '@/ui/card-row'
import { PressableLink } from '@/ui/pressable'

/** The row on Progress and on "Since day one" that opens "What it knows about you". */
export function KnownRow() {
  const t = useTranslations('known')
  return (
    <PressableLink href="/progress/known" className={cardRowClass}>
      <CardRowContent title={t('row')}>
        <span className="text-label text-ink-2">{t('rowHint')}</span>
      </CardRowContent>
    </PressableLink>
  )
}
