'use client'

import { type BodyMetric, type DailyWeight, type LocalDate } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'

import { WeighInSheet } from '@/features/body/weigh-in-sheet'
import { formatDay } from '@/features/history/dates'
import { Button } from '@/ui/button'
import { Chevron } from '@/ui/chevron'
import { Pressable } from '@/ui/pressable'
import { Unfold } from '@/ui/unfold'

// How many days a tap shows, about a month of weigh-ins.
const PAGE = 30

/**
 * Every weigh-in on the weight page, newest first, folded behind one row (M4-23).
 * A tap on one opens the weigh-in sheet for its day, to correct or delete it.
 * `days` holds one weight a day, oldest first; `rows` are the rows behind them.
 */
export function WeighInList({
  days,
  rows,
  today,
}: {
  days: readonly DailyWeight[]
  rows: readonly BodyMetric[]
  today: LocalDate
}) {
  const t = useTranslations('progress.weight')
  const locale = useLocale()
  const tenth = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })
  const [open, setOpen] = useState(false)
  const [shown, setShown] = useState(PAGE)
  // The key mounts the sheet afresh on each opening, so it starts from the stored values.
  const [sheet, setSheet] = useState<{ date: LocalDate; open: boolean; key: number } | null>(null)

  return (
    <section className="rounded-group bg-surface px-16">
      <h2>
        <Pressable
          aria-expanded={open}
          onClick={() => {
            setOpen(!open)
            setShown(PAGE)
          }}
          className="flex w-full items-center justify-between gap-12 py-16 text-left text-label text-ink-2"
        >
          {t('weighIns')}
          <span className="flex items-center gap-4">
            {t('weighInCount', { count: days.length })}
            <Chevron direction="right" open={open} />
          </span>
        </Pressable>
      </h2>
      <Unfold open={open}>
        <div className="pb-4">
          <ul>
            {days
              .slice(-shown)
              .toReversed()
              .map(({ localDate, weightKg }) => (
                <li key={localDate} className="border-t border-line">
                  <Pressable
                    onClick={() => {
                      setSheet({ date: localDate, open: true, key: (sheet?.key ?? 0) + 1 })
                    }}
                    className="flex w-full items-center gap-8 py-12 text-left"
                  >
                    <span className="flex-1 text-body">{formatDay(localDate, locale)}</span>
                    <span className="num text-body font-semibold">
                      {tenth.format(weightKg)}{' '}
                      <span className="text-label font-normal text-ink-2">kg</span>
                    </span>
                    <span className="text-ink-3">
                      <Chevron direction="right" />
                    </span>
                  </Pressable>
                </li>
              ))}
          </ul>
          {days.length > shown && (
            <Button
              kind="second"
              size="small"
              onClick={() => {
                setShown(shown + PAGE)
              }}
              className="mt-8 mb-12 w-full"
            >
              {t('moreWeighIns')}
            </Button>
          )}
        </div>
      </Unfold>
      {sheet !== null && (
        <WeighInSheet
          key={sheet.key}
          open={sheet.open}
          onClose={() => {
            setSheet({ ...sheet, open: false })
          }}
          today={today}
          rows={rows}
          startDate={sheet.date}
        />
      )}
    </section>
  )
}
