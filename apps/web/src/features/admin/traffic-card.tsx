'use client'

import type { AdminOverview, LocalDate } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'

import { formatShortDay } from '@/features/history/dates'
import { Pressable } from '@/ui/pressable'

import { trafficVerdict } from './figures'

const BARS_HEIGHT = 80
// A bar's share of the height: room for the mark of an error above the tallest
// one, and enough of the shortest to be seen.
const TALLEST = 84
const SHORTEST = 4

/** The requests of one day, and the days before it as bars that pick another. */
export function TrafficCard({ days }: { days: AdminOverview['days'] }) {
  const t = useTranslations('admin.traffic')
  const locale = useLocale()
  const today = days.length - 1
  const [picked, setPicked] = useState(today)
  const day = days[picked]
  const first = days[0]
  if (day === undefined || first === undefined) return null

  const count = new Intl.NumberFormat(locale)
  const most = Math.max(1, ...days.map(({ requests }) => requests))
  const nameOf = (index: number, date: LocalDate) =>
    index === today ? t('today') : formatShortDay(date, locale)
  const verdict = trafficVerdict(days, picked)

  return (
    <section aria-label={t('label')} className="flex flex-col gap-12 rounded-group bg-surface p-16">
      <div aria-live="polite" className="flex flex-col gap-12">
        <h2 className="text-label text-ink-2">{t('of', { day: nameOf(picked, day.date) })}</h2>
        <p className="flex items-baseline gap-8">
          <span className="num text-display">{count.format(day.requests)}</span>
          <span className="text-body text-ink-2">{t('unit', { count: day.requests })}</span>
        </p>
        <p className="flex items-center gap-8 text-label text-ink-2">
          <span
            aria-hidden
            className={`size-8 shrink-0 rounded-full ${verdict === 'errors' ? 'bg-short' : 'bg-ink-3'}`}
          />
          <span>
            <span className={`font-semibold ${verdict === 'errors' ? 'text-short' : 'text-ink'}`}>
              {t(`${verdict}.word`, { count: day.errors })}
            </span>
            {verdict !== 'clear' && t(`${verdict}.why`, { days: days.length })}
          </span>
        </p>
      </div>
      <div className="flex flex-col gap-8">
        <div
          role="group"
          aria-label={t('days', { days: days.length })}
          className="flex gap-4"
          style={{ height: BARS_HEIGHT }}
        >
          {days.map(({ date, requests, errors }, index) => (
            <Pressable
              key={date}
              aria-pressed={index === picked}
              aria-label={t('bar', { day: nameOf(index, date), requests, errors })}
              onClick={() => {
                setPicked(index)
              }}
              className="flex h-full min-w-0 flex-1 flex-col justify-end gap-4"
            >
              {errors > 0 && <span className="h-8 w-full shrink-0 rounded-full bg-short" />}
              <span
                className={`fade-colors w-full rounded-ctl ${index === picked ? 'bg-ink' : 'bg-mark'}`}
                style={{
                  height: `${String(Math.max(SHORTEST, (requests / most) * TALLEST))}%`,
                }}
              />
            </Pressable>
          ))}
        </div>
        <p aria-hidden className="flex justify-between text-label text-ink-3">
          <span>{formatShortDay(first.date, locale)}</span>
          <span>{t('today')}</span>
        </p>
      </div>
    </section>
  )
}
