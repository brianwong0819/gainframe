'use client'

import {
  addDays,
  dailyWeights,
  type LocalDate,
  rateStatus,
  targetRange,
  weeklyRate,
  weighInOverdue,
  weighInsNeeded,
  weightTrend,
} from '@gainframe/shared'
import { scaleLinear } from '@visx/scale'
import { Area, LinePath } from '@visx/shape'
import { useLocale, useTranslations } from 'next-intl'

import { weightData } from '@/db/body-metrics'
import { db } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'
import { RateVerdict } from '@/features/body/weight-card'
import { WeighInButton } from '@/features/body/weigh-in-button'
import { formatShortDay } from '@/features/history/dates'
import { useToday } from '@/i18n/use-today'
import { Chevron } from '@/ui/chevron'
import { useWidth } from '@/ui/plot'
import { PressableLink } from '@/ui/pressable'

import { endDotClass } from './weight-chart'

const readWeight = () => weightData(db)

// The Progress page shows the last twelve weeks, or four while the history is shorter, like the weight page.
const SPAN_DAYS = 84
const SHORT_SPAN_DAYS = 28
const HEIGHT = 84
const DOTS_HEIGHT = 56
const PAD = 6

const at = (date: LocalDate) => Date.parse(`${date}T12:00:00.000Z`)

/**
 * The weight card of the Progress page ("Progress charts" in
 * docs/design/progress.md): the 7-day average, the weekly rate against the
 * target (or, after a week without a weigh-in, the day of the last one) and a
 * small chart of the last twelve weeks, opening the weight page.
 * Before seven weigh-ins it is the first-days version: the latest weigh-in,
 * the dots logged so far, how many more days the average needs, and the button
 * that logs today's weight. Its heading opens the weight page too.
 */
export function WeightSummary() {
  const t = useTranslations('progress')
  const tWeight = useTranslations('weight')
  const locale = useLocale()
  const tenth = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })
  const today = useToday()
  const [box, width] = useWidth()
  const data = useLiveQuery(readWeight)
  if (data === undefined) return null

  const days = dailyWeights(data.rows)
  const trend = weightTrend(days)
  const latest = trend.at(-1)
  const needed = weighInsNeeded(days)

  if (latest === undefined || needed > 0) {
    const y = scaleLinear<number>({
      domain: [
        Math.min(...days.map(({ weightKg }) => weightKg)) - 0.5,
        Math.max(...days.map(({ weightKg }) => weightKg)) + 0.5,
      ],
      range: [DOTS_HEIGHT - PAD, PAD],
    })
    // One slot per day the average needs, so the dots fill in left to right.
    const x = (index: number) => PAD * 2 + (index * (width - PAD * 4)) / (days.length + needed - 1)
    return (
      <section className="flex flex-col gap-8 rounded-group bg-surface p-16">
        <PressableLink
          href="/progress/weight"
          className="-my-12 flex items-center justify-between gap-12 py-12 text-label text-ink-2"
        >
          <h2>{latest === undefined ? tWeight('heading') : t('weightLatest')}</h2>
          <span className="flex items-center gap-4">
            {days.length > 0 && t('daysLogged', { count: days.length })}
            <Chevron direction="right" />
          </span>
        </PressableLink>
        {latest !== undefined && (
          <p className="flex items-baseline gap-4">
            <span className="num text-title">{tenth.format(latest.weightKg)}</span>
            <span className="text-label text-ink-2">kg</span>
          </p>
        )}
        <div ref={box} style={{ height: latest === undefined ? 0 : DOTS_HEIGHT }}>
          {width > 0 && latest !== undefined && (
            <svg
              width={width}
              height={DOTS_HEIGHT}
              role="img"
              aria-label={t('weightDotsLabel', { count: days.length })}
            >
              {days.map(({ localDate, weightKg }, index) => (
                <circle
                  key={localDate}
                  cx={x(index)}
                  cy={y(weightKg)}
                  r={index === days.length - 1 ? 5 : 4}
                  className={index === days.length - 1 ? 'fill-ink stroke-surface' : 'fill-ink-3'}
                  strokeWidth={2}
                />
              ))}
            </svg>
          )}
        </div>
        <p className="text-body text-ink-2">
          {latest === undefined ? tWeight('empty') : t('weightNeedMore', { count: needed })}
        </p>
        <WeighInButton rows={data.rows} today={today} kind="second" className="mt-4">
          {t('logToday')}
        </WeighInButton>
      </section>
    )
  }

  const firstDate = trend[0]?.localDate ?? today
  const spanDays = firstDate > addDays(today, 1 - SHORT_SPAN_DAYS) ? SHORT_SPAN_DAYS : SPAN_DAYS
  const points = trend.filter(({ localDate }) => localDate >= addDays(today, 1 - spanDays))
  // The axis starts at the first weigh-in in the span, not at an empty edge.
  const from = points[0]?.localDate ?? latest.localDate
  const overdue = weighInOverdue(latest.localDate, today)
  const weekly = overdue ? null : weeklyRate(days)
  const status = weekly === null ? null : rateStatus(weekly.pctPerWeek, data.phase)
  const range = targetRange(points, data.phase)
  const values = [
    // The only value when the last weigh-in is older than the span.
    latest.averageKg,
    ...points.map(({ averageKg }) => averageKg),
    ...range.flatMap(({ lowKg, highKg }) => [lowKg, highKg]),
  ]
  const x = scaleLinear<number>({
    domain: [at(from), at(today)],
    range: [PAD, Math.max(PAD, width - PAD)],
  })
  const y = scaleLinear<number>({
    domain: [Math.min(...values), Math.max(...values)],
    range: [HEIGHT - PAD, PAD],
  })

  return (
    <PressableLink
      href="/progress/weight"
      className="flex flex-col gap-4 rounded-group bg-surface p-16"
    >
      <div className="flex items-center justify-between gap-12 text-label text-ink-2">
        <h2>{latest.isAverage ? tWeight('averageHeading') : t('weightLatest')}</h2>
        <Chevron direction="right" />
      </div>
      <p className="flex items-baseline gap-4 pt-4">
        <span className="num text-title">{tenth.format(latest.averageKg)}</span>
        <span className="text-label text-ink-2">kg</span>
      </p>
      <RateVerdict
        weekly={weekly}
        averageKg={latest.averageKg}
        phase={data.phase}
        overdueSince={overdue ? latest.localDate : null}
      />
      <div ref={box} className="mt-8" style={{ height: HEIGHT }}>
        {width > 0 && (
          <svg width={width} height={HEIGHT} role="img" aria-label={t('weightChartLabel')}>
            <Area
              data={range}
              x={({ localDate }) => x(at(localDate))}
              y0={({ lowKg }) => y(lowKg)}
              y1={({ highKg }) => y(highKg)}
              className="fill-accent-wash"
            />
            <LinePath
              data={points}
              x={({ localDate }) => x(at(localDate))}
              y={({ averageKg }) => y(averageKg)}
              pathLength={1}
              className="chart-draw fill-none stroke-ink"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle
              cx={x(at(latest.localDate))}
              cy={y(latest.averageKg)}
              r={5}
              className={`stroke-surface ${status === null ? 'fill-ink' : endDotClass[status]}`}
              strokeWidth={2}
            />
          </svg>
        )}
      </div>
      <div className="flex justify-between pt-4 text-caption text-ink-2">
        <span>{formatShortDay(from, locale)}</span>
        <span>{t('today')}</span>
      </div>
    </PressableLink>
  )
}
