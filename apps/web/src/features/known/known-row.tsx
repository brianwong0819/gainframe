'use client'

import { useTranslations } from 'next-intl'

import { Chevron } from '@/ui/chevron'
import { PressableLink } from '@/ui/pressable'

/** The row on Progress and on "Since day one" that opens "What it knows about you". */
export function KnownRow() {
  const t = useTranslations('known')
  return (
    <PressableLink
      href="/progress/known"
      className="flex items-center justify-between gap-12 rounded-group bg-surface p-16"
    >
      <span className="flex flex-col gap-4">
        <span className="text-body font-semibold">{t('row')}</span>
        <span className="text-label text-ink-2">{t('rowHint')}</span>
      </span>
      <span className="text-ink-3">
        <Chevron direction="right" />
      </span>
    </PressableLink>
  )
}
