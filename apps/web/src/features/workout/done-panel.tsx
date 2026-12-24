'use client'

import { useLocale, useTranslations } from 'next-intl'
import type { ReactNode } from 'react'

import { Pressable } from '@/ui/pressable'

// Takes the set panel's place once every set is done: what the workout came
// to, and the finish button in the thumb zone.
export function DonePanel({
  done,
  volumeKg,
  records,
  countdown,
  onFinish,
}: {
  done: number
  volumeKg: number
  records: number
  // A rest still runs when the sets after it were deleted.
  countdown: ReactNode
  onFinish: () => void
}) {
  const t = useTranslations('workout')
  const tHistory = useTranslations('history')
  const locale = useLocale()
  const volume = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(volumeKg)
  return (
    <div className="dock-panel flex flex-col gap-12 rounded-group bg-surface p-16">
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-8">
          <p className="text-body font-semibold">{t('allDone', { done })}</p>
          {countdown}
        </div>
        {/* Holds and cardio add no volume, so a workout of only those leaves it out. */}
        {(volumeKg > 0 || records > 0) && (
          <p className="text-label text-ink-2">
            {volumeKg > 0 && (
              <>
                <span className="num">{volume}</span> {t('unit.kg')}
              </>
            )}
            {volumeKg > 0 && records > 0 && ' · '}
            {records > 0 && (
              <span className="font-semibold text-accent">
                {tHistory('records', { count: records })}
              </span>
            )}
          </p>
        )}
      </div>
      <Pressable
        onClick={onFinish}
        className="rounded-ctl bg-accent py-12 text-body font-semibold text-accent-ink"
      >
        {t('finish')}
      </Pressable>
    </div>
  )
}
