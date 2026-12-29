'use client'

import { useTranslations } from 'next-intl'

import { useAiAccess } from '@/features/ai-access/use-ai-access'
import { cardRowClass, CardRowContent } from '@/ui/card-row'
import { PressableLink } from '@/ui/pressable'

// The row on Today that opens the coach. Without AI access it is
// greyed, and in place of the hint one line says where the user stands; its page
// takes the request (M6-09).
export function CoachRow() {
  const t = useTranslations('coach')
  const tAccess = useTranslations('aiAccess.row')
  const access = useAiAccess()
  const allowed = access?.state === 'allowed'
  return (
    <PressableLink href="/coach" className={cardRowClass}>
      <CardRowContent
        title={
          <span className={allowed ? 'text-ink' : 'text-ink-3'}>
            {t('title')} <span className="text-label text-accent">{t('aiTag')}</span>
          </span>
        }
      >
        {access !== undefined && (
          <span
            className={`text-label ${access.state === 'allowed' ? 'text-ink-2' : 'text-ink-3'}`}
          >
            {access.state === 'allowed' ? t('rowHint') : tAccess(access.state)}
          </span>
        )}
      </CardRowContent>
    </PressableLink>
  )
}
