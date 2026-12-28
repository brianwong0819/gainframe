'use client'

import {
  addDays,
  type DailyWeight,
  type LocalDate,
  type Phase,
  rateStatus,
  targetRange,
  weeklyRate,
  weighInOverdue,
  type WeightJourney,
} from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'

import { formatDay, formatShortDay } from '@/features/history/dates'
import { WeightChart } from '@/features/progress/weight-chart'
import { ButtonLink } from '@/ui/button'
import { RollingNumber } from '@/ui/rolling-number'

import { useArrived } from '@/ui/use-arrived'

/**
 * Weight since day one, the page's hero ("Since day one" in
 * docs/design/journey.md): the change of the 7-day average from the first
 * week, the first and latest averages, the average rate, and the chart with
 * the target range and the weight milestones as hollow points. The latest point
 * has the colour of the weight page's verdict: the last week's rate over every
 * weigh-in (`days`), not the average rate since day one, and none once the last
 * weigh-in is too old to judge from.
 */
export function JourneyWeight({
  weight,
  days,
  phase,
  today,
  marks,
}: {
  weight: WeightJourney | null
  days: readonly DailyWeight[]
  phase: Phase | null
  today: LocalDate
  marks: readonly LocalDate[]
}) {
  const t = useTranslations('journey.weight')
  const tWeight = useTranslations('progress.weight')
  const tNeeded = useTranslations('weight')
  const locale = useLocale()
  const arrived = useArrived()
  const [reading, setReading] = useState<number | null>(null)
  const [tenth] = useState(
    () => new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
  )
  const [signed] = useState(
    () =>
      new Intl.NumberFormat(locale, {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
        signDisplay: 'exceptZero',
      }),
  )
  const [signedRate] = useState(
    () =>
      new Intl.NumberFormat(locale, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
        signDisplay: 'exceptZero',
      }),
  )
  const [yFormat] = useState(() => (value: number) => tenth.format(value))

  if (weight === null) {
    return (
      <section className="flex flex-col gap-12 rounded-group bg-surface p-16">
        <h2 className="text-label text-ink-2">{t('headingLatest')}</h2>
        <p className="text-body text-ink-2">{t('empty')}</p>
        <ButtonLink kind="second" href="/progress/weight">
          {t('log')}
        </ButtonLink>
      </section>
    )
  }

  const { trend, firstDate, firstKg, latest, needed, changeKg, kgPerWeek } = weight
  const weekly = weighInOverdue(latest.localDate, today) ? null : weeklyRate(days)
  const status = weekly === null ? null : rateStatus(weekly.pctPerWeek, phase)
  const range = targetRange(trend, phase)
  const span =
    (Date.parse(`${today}T12:00:00Z`) - Date.parse(`${firstDate}T12:00:00Z`)) / 86_400_000
  const xLabels = [
    formatShortDay(firstDate, locale),
    formatShortDay(addDays(firstDate, Math.round(span / 2)), locale),
    tWeight('today'),
  ] as const
  const read = reading === null ? undefined : trend[reading]
  // The same figure and name as on Today and the weight page.
  const averaged = needed === 0 && latest.isAverage
  const shown = changeKg ?? (needed > 0 ? latest.weightKg : latest.averageKg)
  const format = changeKg === null ? tenth : signed
  let heading = t(changeKg !== null ? 'heading' : averaged ? 'headingLatest' : 'headingReading')
  let figure = (
    <RollingNumber
      value={arrived ? format.format(shown) : format.format(shown).replace(/\d/g, '0')}
    />
  )
  if (read !== undefined) {
    const date = formatDay(read.localDate, locale)
    heading = needed === 0 && read.isAverage ? tWeight('readingLabel', { date }) : date
    figure = <>{tenth.format(needed > 0 ? read.weightKg : read.averageKg)}</>
  }

  return (
    <section className="flex flex-col gap-4 rounded-group bg-surface p-16">
      <h2 className="text-label text-ink-2">{heading}</h2>
      <p className="flex items-baseline gap-4 pt-4">
        <span className="num text-title">{figure}</span>
        <span className="text-label text-ink-2">kg</span>
        {changeKg !== null && read === undefined && (
          <span className="num ml-auto text-label text-ink-2">
            {t('span', { from: tenth.format(firstKg), to: tenth.format(latest.averageKg) })}
          </span>
        )}
      </p>
      <p className="text-label text-ink-2">
        {needed > 0
          ? tNeeded('needMore', { count: needed })
          : kgPerWeek === null
            ? t('needWeek')
            : t('perWeek', { change: signedRate.format(kgPerWeek) })}
      </p>
      <div className="pt-8">
        <WeightChart
          points={trend}
          range={range}
          status={status}
          from={firstDate}
          to={today}
          xLabels={xLabels}
          yFormat={yFormat}
          reading={reading}
          onRead={setReading}
          draw
          marks={marks}
        />
      </div>
      <div className="flex flex-wrap gap-x-16 gap-y-4 pt-8 text-label text-ink-2">
        {range.length > 0 && (
          <span className="flex items-center gap-4">
            <svg width="14" height="10" aria-hidden>
              <rect width="14" height="10" rx="2" className="fill-accent-soft" />
            </svg>
            {tWeight('legendRange')}
          </span>
        )}
        {marks.length > 0 && (
          <span className="flex items-center gap-4">
            <svg width="10" height="10" aria-hidden>
              <circle cx="5" cy="5" r="3.5" className="fill-none stroke-ink" strokeWidth={2} />
            </svg>
            {t('legendMilestone')}
          </span>
        )}
      </div>
    </section>
  )
}
