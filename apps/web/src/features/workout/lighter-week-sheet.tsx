'use client'

import { toLocalDate } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'

import { lighterWeeks } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'
import { deviceTimeZone } from '@/i18n/time-zone'
import { Pressable } from '@/ui/pressable'
import { Sheet } from '@/ui/sheet'

import { formatDay } from '../history/dates'

const loadNext = () => lighterWeeks.next(deviceTimeZone())

/**
 * Starts a lighter week without a stalled lift asking for one ("Lighter week"
 * in docs/design/progress.md): when it helps, what it changes and its last day,
 * before the one button.
 */
export function LighterWeekSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTranslations('lighterWeek')
  return (
    <Sheet open={open} onClose={onClose} closeLabel={t('close')} title={t('open')}>
      <Offer onStarted={onClose} />
    </Sheet>
  )
}

// Mounted only while the sheet is open, so the days are counted from the day
// it was opened, not from when the page was.
function Offer({ onStarted }: { onStarted: () => void }) {
  const t = useTranslations('lighterWeek')
  const locale = useLocale()
  const [today] = useState(() => toLocalDate(new Date().toISOString(), deviceTimeZone()))
  const next = useLiveQuery(loadNext)
  return (
    <div className="flex flex-col gap-16">
      <p className="text-body text-ink-2">{t('when')}</p>
      <div className="flex flex-col gap-4">
        <p className="text-body font-semibold">{t('rule')}</p>
        {next !== undefined && (
          <p className="text-body text-ink-2">
            {t(next.startsOn > today ? 'fromTomorrow' : 'until', {
              date: formatDay(next.endsOn, locale),
            })}
          </p>
        )}
      </div>
      <Pressable
        onClick={() => {
          void lighterWeeks.start(deviceTimeZone()).then(onStarted)
        }}
        className="rounded-ctl bg-accent py-12 text-body font-semibold text-accent-ink"
      >
        {t('start')}
      </Pressable>
    </div>
  )
}
