'use client'

import {
  addDays,
  compositionChange,
  dailyWeights,
  rateStatus,
  targetRange,
  weeklyAverages,
  weeklyRate,
  weighInOverdue,
  weighInsNeeded,
  weightTrend,
} from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'

import { weightData } from '@/db/body-metrics'
import { db, weightGoals } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'
import { WeighInButton } from '@/features/body/weigh-in-button'
import { formatShortDay } from '@/features/history/dates'
import { useToday } from '@/i18n/use-today'
import { SegmentedControl } from '@/ui/segmented-control'
import { SettleGate } from '@/ui/settle-gate'

import { EnergyCalibrationCard } from './energy-calibration-card'
import { FoodCheckCard } from './food-check-card'
import { GainVerdictCard } from './gain-verdict-card'
import { MeasurementCard } from './measurement-card'
import { WeighInList } from './weigh-in-list'
import { WeightGoalRow } from './weight-goal-row'
import { WeightReadingCard } from './weight-reading-card'

const readWeight = async () => {
  const [weight, goal] = await Promise.all([weightData(db), weightGoals.get()])
  return { ...weight, goal }
}

const ranges = ['4w', '12w', 'all'] as const
type Range = (typeof ranges)[number]
const rangeDays: Record<Exclude<Range, 'all'>, number> = { '4w': 28, '12w': 84 }
// Until bw picks a range, the page opens on 4 weeks while the weigh-ins cover
// less than that, and on 12 weeks after.
const SHORT_HISTORY_DAYS = rangeDays['4w']
const WEEKS_LISTED = 5

/**
 * The weight page ("Progress charts" in docs/design/progress.md): the range
 * control, the card with the 7-day average and the chart, the goal weight, the energy target
 * check, the comparison with the food log, whether the gain is likely muscle, the body measurements, the weekly
 * averages, every weigh-in behind one row, the change between two scans, and
 * "Log today's weight" docked at the bottom.
 */
export function WeightProgress() {
  const t = useTranslations('progress.weight')
  const locale = useLocale()
  const tenth = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })
  const signed = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
    signDisplay: 'exceptZero',
  })
  const change = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    signDisplay: 'exceptZero',
  })
  const today = useToday()
  const [picked, setPicked] = useState<Range | null>(null)
  const [ranged, setRanged] = useState(false)
  const data = useLiveQuery(readWeight)
  if (data === undefined) return null

  const days = dailyWeights(data.rows)
  const trend = weightTrend(days)
  const showTrend = weighInsNeeded(days) === 0
  const firstDate = trend[0]?.localDate ?? today
  const shortHistory = firstDate > addDays(today, 1 - SHORT_HISTORY_DAYS)
  const range = picked ?? (shortHistory ? '4w' : '12w')
  const rangeStart = range === 'all' ? firstDate : addDays(today, 1 - rangeDays[range])
  const points = trend.filter(({ localDate }) => localDate >= rangeStart)
  // The axis starts at the first weigh-in in the range, not at an empty edge.
  const from = points[0]?.localDate ?? rangeStart
  const latest = trend.at(-1)
  const overdueSince =
    latest !== undefined && weighInOverdue(latest.localDate, today) ? latest.localDate : null
  // Without a rate, neither the chart nor the food check judges the weight.
  const weekly = overdueSince === null ? weeklyRate(days) : null
  const wedge = showTrend ? targetRange(points, data.phase) : null
  const weeks = weeklyAverages(days, WEEKS_LISTED)
  const scans = compositionChange(data.rows)
  const loggedToday = data.rows.at(-1)?.localDate === today

  return (
    <>
      {trend.length > 0 && (
        <SegmentedControl
          label={t('rangeLabel')}
          options={ranges}
          value={range}
          onChange={(next) => {
            setPicked(next)
            setRanged(true)
          }}
          optionLabel={(option) => t(`range.${option}`)}
        />
      )}
      <WeightReadingCard
        range={range}
        points={points}
        latest={latest}
        wedge={wedge}
        weekly={weekly}
        overdueSince={overdueSince}
        phase={data.phase}
        needed={weighInsNeeded(days)}
        from={from}
        today={today}
        draw={!ranged}
      />
      {latest !== undefined && (
        <WeightGoalRow
          goal={data.goal}
          days={days}
          averageKg={latest.averageKg}
          phase={data.phase}
          today={today}
        />
      )}
      <SettleGate>
        <EnergyCalibrationCard today={today} />
        {trend.length > 0 && (
          <FoodCheckCard
            today={today}
            status={
              weekly === null || !showTrend ? null : rateStatus(weekly.pctPerWeek, data.phase)
            }
            phase={data.phase}
          />
        )}

        <GainVerdictCard today={today} />
        <MeasurementCard today={today} />

        {weeks.length > 0 && (
          <section className="rounded-group bg-surface px-16 pt-16 pb-4">
            <table className="w-full">
              <thead>
                <tr className="text-label text-ink-2">
                  <th className="pb-8 text-left font-medium">{t('weeks')}</th>
                  <th className="pb-8 text-right font-medium" colSpan={2}>
                    {t('vsWeekBefore')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {weeks.map((week) => (
                  <tr key={week.to} className="border-t border-line">
                    <td className="py-12 text-body">
                      {t('weekSpan', {
                        from: formatShortDay(week.from, locale),
                        to: formatShortDay(week.to, locale),
                      })}
                    </td>
                    <td className="num py-12 pl-12 text-right text-body font-semibold whitespace-nowrap">
                      {tenth.format(week.averageKg)}{' '}
                      <span className="text-label font-normal text-ink-2">kg</span>
                    </td>
                    <td className="num py-12 pl-16 text-right text-label text-ink-2">
                      {week.changeKg === null ? '–' : change.format(week.changeKg)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {days.length > 0 && <WeighInList days={days} rows={data.rows} today={today} />}

        {scans !== null && (
          <section className="flex flex-col gap-12 rounded-group bg-surface p-16">
            <div className="flex justify-between gap-12 text-label text-ink-2">
              <h2>{t('composition')}</h2>
              <span>
                {t('compositionSpan', {
                  from: formatShortDay(scans.from, locale),
                  to: formatShortDay(scans.to, locale),
                })}
              </span>
            </div>
            <dl className="grid grid-cols-3 gap-12">
              {(
                [
                  ['compositionWeight', scans.weightKg],
                  ['compositionLean', scans.leanKg],
                  ['compositionFat', scans.fatKg],
                ] as const
              ).map(([key, value]) => (
                <div key={key} className="flex flex-col-reverse">
                  <dt className="text-label text-ink-2">{t(key)}</dt>
                  <dd className="flex items-baseline gap-4 whitespace-nowrap">
                    <span className="num text-section">{signed.format(value)}</span>
                    <span className="text-label text-ink-2">kg</span>
                  </dd>
                </div>
              ))}
            </dl>
            <p className="text-label font-normal text-ink-2">{t('compositionNote')}</p>
          </section>
        )}
      </SettleGate>

      <div className="screen-dock">
        <WeighInButton rows={data.rows} today={today} kind="main" className="w-full">
          {loggedToday ? t('editToday') : t('logToday')}
        </WeighInButton>
      </div>
    </>
  )
}
