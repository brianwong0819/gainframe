'use client'

import {
  addDays,
  type LocalDate,
  type Phase,
  type RangePoint,
  rateStatus,
  type TrendPoint,
  type WeeklyRate,
} from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useMemo, useState } from 'react'

import { RateVerdict } from '@/features/body/weight-card'
import { formatDay, formatShortDay } from '@/features/history/dates'
import { CrossFade } from '@/ui/cross-fade'
import { RollingNumber } from '@/ui/rolling-number'

import { WeightChart, WeightLegend } from './weight-chart'

/**
 * The weight page's main card: the 7-day average with the weekly rate as a
 * verdict line, the chart and its legend. Reading the chart puts the day under
 * the finger in the header. The reading lives here, not in the page, so a
 * drag re-renders this card only; a new range mounts a new card.
 */
export function WeightReadingCard({
  points,
  latest,
  wedge,
  weekly,
  overdueSince,
  phase,
  needed,
  from,
  today,
  range,
  draw,
}: {
  points: readonly TrendPoint[]
  latest: TrendPoint | undefined
  wedge: readonly RangePoint[] | null
  weekly: WeeklyRate | null
  // The day of a last weigh-in that is too old to judge from, else null.
  overdueSince: LocalDate | null
  phase: Phase | null
  needed: number
  from: LocalDate
  today: LocalDate
  // Names the range shown; another one replaces the chart and ends the reading.
  range: string
  draw: boolean
}) {
  const t = useTranslations('progress.weight')
  const tWeight = useTranslations('weight')
  const locale = useLocale()
  const [tenth] = useState(
    () => new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
  )
  const [reading, setReading] = useState<number | null>(null)
  const [shownRange, setShownRange] = useState(range)
  if (range !== shownRange) {
    setShownRange(range)
    setReading(null)
  }
  const xLabels = useMemo(() => {
    const spanDays =
      (Date.parse(`${today}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000
    return [
      formatShortDay(from, locale),
      formatShortDay(addDays(from, Math.round(spanDays / 2)), locale),
      t('today'),
    ] as const
  }, [from, today, locale, t])
  const [yFormat] = useState(() => (value: number) => tenth.format(value))

  if (latest === undefined) {
    return (
      <section className="rounded-group bg-surface p-16">
        <p className="text-body text-ink-2">{tWeight('empty')}</p>
      </section>
    )
  }

  const showTrend = needed === 0
  const status = weekly === null ? null : rateStatus(weekly.pctPerWeek, phase)
  const read = reading === null ? undefined : points[reading]
  const latestDate =
    latest.localDate === today ? t('today') : formatShortDay(latest.localDate, locale)

  let label
  let value
  let sub
  if (read !== undefined) {
    const date = formatDay(read.localDate, locale)
    label = read.isAverage ? t('readingLabel', { date }) : date
    value = showTrend ? read.averageKg : read.weightKg
    sub = (
      <p className="num text-label text-ink-2">
        {t('readingWeighIn', { weight: tenth.format(read.weightKg) })}
      </p>
    )
  } else if (showTrend) {
    label = t(latest.isAverage ? 'averageLabel' : 'latestLabel', { date: latestDate })
    value = latest.averageKg
    sub = (
      <RateVerdict
        weekly={weekly}
        averageKg={latest.averageKg}
        phase={phase}
        overdueSince={overdueSince}
      />
    )
  } else {
    label = t('latestLabel', { date: latestDate })
    value = latest.weightKg
    sub = <p className="text-label text-ink-2">{tWeight('needMore', { count: needed })}</p>
  }

  return (
    <section className="flex flex-col gap-4 rounded-group bg-surface p-16">
      <h2 className="text-label text-ink-2">{label}</h2>
      <p className="flex items-baseline gap-4 pt-4">
        <span className="num text-title">
          {read === undefined ? <RollingNumber value={tenth.format(value)} /> : tenth.format(value)}
        </span>
        <span className="text-label text-ink-2">kg</span>
      </p>
      {sub}
      <div className="pt-8">
        {points.length === 0 ? (
          <p className="py-28 text-center text-body text-ink-2">{t('noneInRange')}</p>
        ) : (
          <CrossFade id={range}>
            <WeightChart
              points={points}
              range={wedge}
              status={status}
              from={from}
              to={today}
              xLabels={xLabels}
              yFormat={yFormat}
              reading={reading}
              onRead={setReading}
              draw={draw}
            />
          </CrossFade>
        )}
      </div>
      {showTrend && points.length > 0 && (
        <div className="pt-8">
          <WeightLegend />
        </div>
      )}
    </section>
  )
}
