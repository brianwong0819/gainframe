'use client'

import {
  dailyWeights,
  type LocalDate,
  type Phase,
  rateStatus,
  type RateStatus,
  targetRate,
  toLocalDate,
  type WeeklyRate,
  weeklyRate,
  weighInsNeeded,
  weightTrend,
} from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import Link from 'next/link'
import { useState } from 'react'

import { weightData } from '@/db/body-metrics'
import { db } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'
import { deviceTimeZone } from '@/i18n/time-zone'
import { Verdict, type VerdictTone } from '@/ui/verdict'

import { WeighInButton } from './weigh-in-button'

const readWeight = () => weightData(db)

const toneOf: Record<RateStatus, VerdictTone> = {
  onTarget: 'ok',
  tooSlow: 'attention',
  tooFast: 'plain',
  offTarget: 'plain',
}

// The weekly rate as a verdict line: whether it is on target, then "+0.25 kg a
// week · target +0.15 to +0.31 kg", the target in kg at the current average.
// `--short` only for too slow. Today's one-row card leaves the target out.
export function RateVerdict({
  weekly,
  averageKg,
  phase,
  showTarget = true,
}: {
  weekly: WeeklyRate | null
  averageKg: number
  phase: Phase | null
  showTarget?: boolean
}) {
  const t = useTranslations('weight')
  const locale = useLocale()
  const rate = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    signDisplay: 'exceptZero',
  })
  if (weekly === null) return <p className="text-label text-ink-2">{t('noRate')}</p>
  const status = rateStatus(weekly.pctPerWeek, phase)
  const target = targetRate(phase)
  // The target follows a signed rate, so only a loss carries its sign.
  const bound = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    signDisplay: 'negative',
  })
  const perWeek = (pct: number) => bound.format((averageKg * pct) / 100)
  return (
    <Verdict tone={toneOf[status]} word={t(`status.${status}`)}>
      {t(showTarget ? 'rate' : 'rateKg', { rate: rate.format(weekly.kgPerWeek) })}
      {showTarget &&
        ` · ${t('targetRate', { min: perWeek(target.min), max: perWeek(target.max) })}`}
    </Verdict>
  )
}

// Body weight on Today, as one row: the seven-day average with the weekly rate
// and whether it is on target, opening the weight page, and "Log weight",
// which opens the weigh-in sheet (two taps to log the day's weight). Before
// seven weigh-ins it shows the latest one and how many more the average needs.
export function WeightCard() {
  const t = useTranslations('weight')
  const locale = useLocale()
  const tenth = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })
  const [today] = useState<LocalDate>(() => toLocalDate(new Date().toISOString(), deviceTimeZone()))
  const data = useLiveQuery(readWeight)
  if (data === undefined) return null

  const days = dailyWeights(data.rows)
  const latest = weightTrend(days).at(-1)
  const needed = weighInsNeeded(days)
  const averaged = latest !== undefined && needed === 0

  return (
    <section className="flex items-center justify-between gap-12 rounded-group bg-surface p-16">
      <Link href="/progress/weight" className="flex min-w-0 flex-1 flex-col gap-4">
        <h2 className="text-label text-ink-2">{averaged ? t('averageHeading') : t('heading')}</h2>
        {latest === undefined ? (
          <p className="text-label text-ink-2">{t('empty')}</p>
        ) : (
          <>
            <p className="flex items-baseline gap-4">
              <span className="num text-section">
                {tenth.format(averaged ? latest.averageKg : latest.weightKg)}
              </span>
              <span className="text-label text-ink-2">kg</span>
            </p>
            {averaged ? (
              <RateVerdict
                weekly={weeklyRate(days)}
                averageKg={latest.averageKg}
                phase={data.phase}
                showTarget={false}
              />
            ) : (
              <p className="text-label text-ink-2">{t('needMore', { count: needed })}</p>
            )}
          </>
        )}
      </Link>
      <WeighInButton
        rows={data.rows}
        today={today}
        className="shrink-0 rounded-full bg-sunk px-16 py-12 text-body font-semibold text-ink"
      >
        {data.rows.at(-1)?.localDate === today ? t('edit') : t('log')}
      </WeighInButton>
    </section>
  )
}
