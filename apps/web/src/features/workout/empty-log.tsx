'use client'

import { useTranslations } from 'next-intl'

import { ButtonLink } from '@/ui/button'
import { EmptyCard } from '@/ui/empty-card'

// A page that only shows finished sets, before there are any: what will be
// there and the way to the Workout tab (Usability rule 4).
export function EmptyLog({ message }: { message: string }) {
  const t = useTranslations('history')
  return (
    <EmptyCard message={message}>
      <ButtonLink kind="main" href="/workout">
        {t('toWorkout')}
      </ButtonLink>
    </EmptyCard>
  )
}
