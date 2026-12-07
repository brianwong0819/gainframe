'use client'

import { useTranslations } from 'next-intl'

import { AiLockedNote, useAiAccess } from '@/features/food/ai-access'
import { Chevron } from '@/ui/chevron'
import { PressableLink } from '@/ui/pressable'

// The row on Today that opens the coach. For an account outside the AI group
// it is greyed, with the line that says how to get AI, as the food photo is;
// the page stays reachable so earlier answers can be read.
export function CoachRow() {
  const t = useTranslations('coach')
  const access = useAiAccess()
  const allowed = access === 'allowed'
  return (
    <PressableLink
      href="/coach"
      aria-describedby="coach-row-locked"
      className="flex items-center justify-between gap-12 rounded-group bg-surface px-16 py-12"
    >
      <span className="flex flex-col">
        <span className={`text-body font-semibold ${allowed ? 'text-ink' : 'text-ink-3'}`}>
          {t('title')} <span className="text-label text-accent">{t('aiTag')}</span>
        </span>
        <span className="text-label text-ink-2">{t('rowHint')}</span>
        <AiLockedNote access={access} id="coach-row-locked" />
      </span>
      <span className="text-ink-3">
        <Chevron direction="right" />
      </span>
    </PressableLink>
  )
}
