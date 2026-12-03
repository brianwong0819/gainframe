'use client'

import {
  addDays,
  dailyWeights,
  domainConfig,
  energyCalibration,
  type LocalDate,
  toLocalDate,
  weightTrend,
} from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { type ReactNode, useCallback, useState } from 'react'

import { liveBodyMetrics } from '@/db/body-metrics'
import { db, repositories } from '@/db/client'
import { foodDay } from '@/db/food'
import { currentProfile, saveKcalTarget } from '@/db/profile'
import { useLiveQuery } from '@/db/use-live-query'
import { RateVerdict } from '@/features/body/weight-card'
import { deviceTimeZone } from '@/i18n/time-zone'
import { Chevron } from '@/ui/chevron'
import { Pressable, PressableLink } from '@/ui/pressable'

const { days: DAYS } = domainConfig.energyCalibration

/**
 * The energy target check (M4-11, "Energy calibration" in
 * docs/design-system.md): when the weight trend of the last three weeks is
 * off the phase's target rate, it suggests a new daily energy target with the
 * figures behind it and applies it in one tap, asks to eat to the current
 * target first, or asks for a fuller food log. Hidden when there is nothing
 * to say. `suggestionOnly` (Today) shows it only with a suggestion.
 */
export function EnergyCalibrationCard({
  today,
  suggestionOnly = false,
}: {
  today: LocalDate
  suggestionOnly?: boolean
}) {
  const t = useTranslations('progress.calibration')
  const locale = useLocale()
  const whole = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 })
  const [applied, setApplied] = useState<{ from: number; to: number } | null>(null)
  const read = useCallback(async () => {
    const [profile, rows] = await Promise.all([currentProfile(db), liveBodyMetrics(db)])
    if (profile === undefined) return null
    const dates = Array.from({ length: DAYS }, (_, index) => addDays(today, index - DAYS))
    const foodDays = await Promise.all(dates.map((date) => foodDay(db, date)))
    const weights = dailyWeights(rows)
    const calibration = energyCalibration({
      today,
      weights,
      foodDays: foodDays.map(({ meals, totals }) => ({ ...totals, meals: meals.length })),
      kcalTarget: profile.kcalTarget,
      phase: profile.phase,
      // A profile backed up before sync version 11 arrives without the time;
      // its creation is the closest known one.
      targetsSince: toLocalDate(profile.kcalTargetSetAt ?? profile.createdAt, deviceTimeZone()),
    })
    const averageKg = weightTrend(weights).at(-1)?.averageKg
    return calibration === null || averageKg === undefined
      ? null
      : { calibration, averageKg, phase: profile.phase, kcalTarget: profile.kcalTarget }
  }, [today])
  const result = useLiveQuery(read)

  const shell = (children: ReactNode) => (
    <section className="flex flex-col gap-8 rounded-group bg-surface px-16 pt-16 pb-4">
      <h2 className="text-label text-ink-2">{t('heading')}</h2>
      {children}
    </section>
  )

  // After the tap the target has changed, so the rule has nothing to say for
  // three weeks; the card stays as a confirmation with Undo until the page is left.
  if (applied !== null) {
    return shell(
      <>
        <p className="text-body">{t('applied', { kcal: whole.format(applied.to) })}</p>
        <Pressable
          className="border-t border-line py-12 text-left text-body font-semibold text-accent"
          onClick={() => {
            void saveKcalTarget(db, repositories, applied.from).then(() => {
              setApplied(null)
            })
          }}
        >
          {t('undo')}
        </Pressable>
      </>,
    )
  }
  if (result === undefined || result === null) return null
  const { calibration, averageKg, phase, kcalTarget } = result
  if (suggestionOnly && calibration.kind !== 'change') return null

  const verdict = <RateVerdict weekly={calibration} averageKg={averageKg} phase={phase} />
  const foodLink = (label: string) => (
    <PressableLink
      href="/food"
      className="flex items-center justify-between border-t border-line py-12 text-body font-semibold"
    >
      {label}
      <span className="text-ink-3">
        <Chevron direction="right" />
      </span>
    </PressableLink>
  )

  if (calibration.kind === 'logMore') {
    return shell(
      <>
        {verdict}
        <p className="text-body">
          {t('logMore', { logged: calibration.loggedDays, min: calibration.minLoggedDays })}
        </p>
        {foodLink(t('openFood'))}
      </>,
    )
  }
  if (calibration.kind === 'followTarget') {
    return shell(
      <>
        {verdict}
        <p className="text-body">
          {t(calibration.direction === 1 ? 'followTargetBelow' : 'followTargetAbove', {
            average: whole.format(calibration.averageKcal),
            target: whole.format(kcalTarget),
            gap: whole.format(Math.abs(calibration.averageKcal - kcalTarget)),
          })}
        </p>
        {foodLink(t('openFood'))}
      </>,
    )
  }
  const { toKcal } = calibration
  return shell(
    <>
      {verdict}
      <p className="text-body">
        {t('change', {
          average: whole.format(calibration.averageKcal),
          logged: calibration.loggedDays,
          from: whole.format(kcalTarget),
          to: whole.format(toKcal),
        })}
      </p>
      <Pressable
        className="mb-12 rounded-ctl bg-accent py-12 text-body font-semibold text-accent-ink"
        onClick={() => {
          void saveKcalTarget(db, repositories, toKcal).then(() => {
            setApplied({ from: kcalTarget, to: toKcal })
          })
        }}
      >
        {t('apply', { kcal: whole.format(toKcal) })}
      </Pressable>
    </>,
  )
}
