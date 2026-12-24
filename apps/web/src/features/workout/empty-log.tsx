'use client'

import { useTranslations } from 'next-intl'

import { ButtonLink } from '@/ui/button'

// A page that only shows finished sets, before there are any: what will be
// there and the way to the Workout tab (Usability rule 4).
export function EmptyLog({ message }: { message: string }) {
  const t = useTranslations('history')
  return (
    <div className="flex flex-col gap-12">
      <p className="text-body text-ink-2">{message}</p>
      <ButtonLink kind="main" href="/workout">
        {t('toWorkout')}
      </ButtonLink>
    </div>
  )
}
