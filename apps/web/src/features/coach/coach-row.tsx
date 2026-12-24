'use client'

import { useTranslations } from 'next-intl'

import { AiLockedNote, useAiAccess } from '@/features/food/ai-access'
import { cardRowClass, CardRowContent } from '@/ui/card-row'
import { PressableLink } from '@/ui/pressable'

// The row on Today that opens the coach. For an account outside the AI group
// it is the one AI entry point left (M7-21): greyed, with the line that says
// how to get AI in place of the hint. Its page says what AI does here.
export function CoachRow() {
  const t = useTranslations('coach')
  const access = useAiAccess()
  const allowed = access === 'allowed'
  return (
    <PressableLink href="/coach" className={cardRowClass}>
      <CardRowContent
        title={
          <span className={allowed ? 'text-ink' : 'text-ink-3'}>
            {t('title')} <span className="text-label text-accent">{t('aiTag')}</span>
          </span>
        }
      >
        {allowed ? (
          <span className="text-label text-ink-2">{t('rowHint')}</span>
        ) : (
          <AiLockedNote access={access} id="coach-row-locked" />
        )}
      </CardRowContent>
    </PressableLink>
  )
}
