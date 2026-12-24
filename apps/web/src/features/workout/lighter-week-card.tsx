'use client'

import type { LighterWeek, LocalDate } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'

import { lighterWeeks } from '@/db/client'
import { deviceTimeZone } from '@/i18n/time-zone'
import { ConfirmButton } from '@/ui/confirm-button'

import { formatDay } from '../history/dates'

/**
 * The lighter week in progress or about to start ("Lighter week" in
 * docs/design/progress.md): what it changes, its last day, and the button that
 * ends it early. The button asks twice, because on the exercise page it comes
 * up near the one that started the week. On the last day there is nothing
 * left to end.
 */
export function LighterWeekCard({ week, today }: { week: LighterWeek; today: LocalDate }) {
  const t = useTranslations('lighterWeek')
  const locale = useLocale()
  const upcoming = week.startsOn > today
  const lastDay = week.endsOn === today
  const date = formatDay(week.endsOn, locale)
  return (
    <section className="flex flex-col gap-8 rounded-group bg-surface p-16">
      <h2 className="text-label text-ink-2">{t('heading')}</h2>
      <p className="text-body font-semibold">{t('rule')}</p>
      <p className="text-body text-ink-2">
        {lastDay ? t('lastDay') : upcoming ? t('fromTomorrow', { date }) : t('until', { date })}
      </p>
      {!lastDay && (
        <ConfirmButton
          label={upcoming ? t('cancel') : t('stop')}
          confirmLabel={upcoming ? t('cancelConfirm') : t('stopConfirm')}
          onConfirm={() => {
            void lighterWeeks.stop(deviceTimeZone())
          }}
        />
      )}
    </section>
  )
}
