'use client'

import type { MealWithItems } from '@/db/food'
import { type NutritionTotals, type Phase, proteinPace } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { type ReactNode, useState } from 'react'

import { Chevron } from '@/ui/chevron'
import { Pressable } from '@/ui/pressable'
import { RollingNumber } from '@/ui/rolling-number'
import { Verdict } from '@/ui/verdict'

import { EnergyGauge } from './energy-gauge'

export interface Targets {
  proteinG: number
  kcal: number
  /** The profile's phase, which places maintenance on the energy gauge. */
  phase: Phase | null
}

// The day at a glance (design/food.md, "Food logging"): protein still to go
// as the large number, which rolls to its new value when a meal is logged,
// eaten / target beside it, a bar with one segment per meal, then the energy
// gauge. Without targets it shows what was eaten and offers
// to set them; with targets, a tap on eaten / target changes them, and a
// verdict line says whether protein is on pace for the hour. A gap is never
// shown as a failure during the day: only a past day that missed uses `--short`.
export function DayCard({
  meals,
  totals,
  targets,
  onEditTargets,
  past = false,
  heading,
  verdict,
  action,
  children,
}: {
  meals: MealWithItems[]
  totals: NutritionTotals
  targets: Targets | null
  onEditTargets: () => void
  /** A day before today, which is over: its verdict is met or missed. */
  past?: boolean
  /** Replaces the "Protein" label, e.g. Today's line about the day's workout. */
  heading?: ReactNode
  /** Replaces the protein pace line, e.g. Today's line after a hard session. */
  verdict?: ReactNode
  /** A button beside "Set daily targets", e.g. Today's way to log a first meal. */
  action?: ReactNode
  /** Rows that continue the card, e.g. Today's suggestion. */
  children?: ReactNode
}) {
  const t = useTranslations('food')
  const locale = useLocale()
  const whole = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 })
  const [hour] = useState(() => {
    const now = new Date()
    return now.getHours() + now.getMinutes() / 60
  })
  const eaten = Math.round(totals.proteinG)
  const toGo = targets === null ? null : Math.max(0, Math.round(targets.proteinG - totals.proteinG))
  // Each meal's share of the bar, capped at the target so the bar stays full.
  const scale = targets === null ? 0 : Math.max(targets.proteinG, totals.proteinG)
  const pace =
    targets === null ? null : proteinPace(totals.proteinG, targets.proteinG, past ? null : hour)
  // A past day counts from a little below the target (`proteinReached`).
  const met = toGo === 0 || pace?.status === 'met'
  return (
    <section className="flex flex-col gap-12 rounded-group bg-surface p-16">
      <div className="flex items-baseline justify-between gap-12">
        {heading ?? <h2 className="text-label text-ink-3">{t('protein')}</h2>}
        {targets !== null && (
          <Pressable
            aria-label={t('editTargets')}
            onClick={onEditTargets}
            className="-my-8 flex items-center gap-4 py-8 text-label text-ink-2"
          >
            <span className="num">
              {t('eatenOfTarget', {
                eaten: whole.format(eaten),
                target: whole.format(targets.proteinG),
              })}
            </span>
            <span className="text-ink-3">
              <Chevron direction="right" />
            </span>
          </Pressable>
        )}
      </div>
      {toGo === null ? (
        <p className="flex items-baseline gap-4">
          <span className="num text-display">{whole.format(eaten)}</span>
          <span className="text-section text-ink-2">{t('unitG')}</span>
        </p>
      ) : (
        <p className="flex flex-wrap items-baseline gap-x-8 gap-y-4">
          {met ? (
            <>
              <span className="num text-display text-accent">
                <RollingNumber value={whole.format(eaten)} />
              </span>
              <span className="text-section text-ink-2">{t('unitG')}</span>
              <span className="text-body text-accent">
                {t('targetMet', { past: String(past) })}
              </span>
            </>
          ) : (
            <>
              <span className="text-body text-ink-2">{t('toGoLead')}</span>
              <span className="num text-display">
                <RollingNumber value={whole.format(toGo)} />
              </span>
              <span className="text-section text-ink-2">{t('unitG')}</span>
            </>
          )}
        </p>
      )}
      {verdict}
      {verdict === undefined && pace?.status === 'onPace' && (
        <Verdict tone="ok" word={t('pace.onPace')}>
          {t('pace.keepUp')}
        </Verdict>
      )}
      {verdict === undefined && pace?.status === 'behind' && (
        <Verdict tone="plain" word={t('pace.behind')}>
          {t('pace.expected', { value: whole.format(pace.expectedG) })}
        </Verdict>
      )}
      {verdict === undefined && pace?.status === 'missed' && (
        <Verdict tone="attention" word={t('pace.missed')}>
          {t('pace.reached', { share: pace.share })}
        </Verdict>
      )}
      {targets !== null && (
        <div aria-hidden className="flex h-8 gap-4 overflow-hidden rounded-full bg-sunk">
          {meals
            .toReversed()
            .filter(({ totals: meal }) => meal.proteinG > 0)
            .map(({ meal, totals: mealTotals }) => (
              <span
                key={meal.id}
                className="h-full bg-accent"
                style={{ width: `${String((mealTotals.proteinG / scale) * 100)}%` }}
              />
            ))}
        </div>
      )}
      {targets === null ? (
        <p className="num text-label text-ink-2">
          {t('energyEaten', { eaten: whole.format(totals.kcal) })}
        </p>
      ) : (
        <EnergyGauge
          eatenKcal={totals.kcal}
          targetKcal={targets.kcal}
          phase={targets.phase}
          past={past}
        />
      )}
      {(targets === null || action !== undefined) && (
        <div className="flex flex-wrap gap-8">
          {targets === null && (
            <Pressable
              onClick={onEditTargets}
              className="rounded-full bg-sunk px-16 py-12 text-label font-semibold text-ink"
            >
              {t('setTargets')}
            </Pressable>
          )}
          {action}
        </div>
      )}
      {children}
    </section>
  )
}
