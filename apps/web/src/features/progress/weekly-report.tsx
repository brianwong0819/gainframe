'use client'

import {
  fillFacts,
  localeSchema,
  type WeeklySnapshot,
  type WeeklySummaryRow,
} from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'

import { formatShortDay } from '@/features/history/dates'
import { keepTogether } from '@/i18n/keep-together'

/** Writes a report's week as its first and last day. */
export function useReportSpan() {
  const t = useTranslations('today.weeklyReport')
  const locale = useLocale()
  return ({ weekStart, weekEnd }: WeeklySnapshot) =>
    t('span', { from: formatShortDay(weekStart, locale), to: formatShortDay(weekEnd, locale) })
}

/** A report's days on target out of the days logged, or null without targets. */
export function useOnTargetDays() {
  const number = new Intl.NumberFormat(useLocale())
  return ({ facts }: WeeklySnapshot) =>
    facts.on_target_days === undefined
      ? null
      : `${number.format(facts.on_target_days.value)}/${number.format(facts.logged_days?.value ?? 0)}`
}

/** Writes a weight change with its sign, to 0.1 kg. */
export function useSignedKg() {
  return new Intl.NumberFormat(useLocale(), { maximumFractionDigits: 1, signDisplay: 'exceptZero' })
}

/**
 * What a weekly report says (M5-06), on Today's sheet and in the list of past
 * reports: workouts, on-target food days and weight change, and for a member
 * of the `ai` group the model's summary and focus, every number filled in
 * from the same snapshot. A lighter week (M9-10) has a fixed line instead, for
 * every user (M5-09).
 */
export function WeeklyReportBody({ row, lighter }: { row: WeeklySummaryRow; lighter: boolean }) {
  const t = useTranslations('today.weeklyReport')
  const locale = useLocale()
  const number = new Intl.NumberFormat(locale)
  const signed = useSignedKg()
  const onTargetDays = useOnTargetDays()(row.snapshot)
  const { facts } = row.snapshot
  const weightChange = facts.weight_change
  const stats: {
    key: 'workouts' | 'logged' | 'onTarget' | 'weight'
    value: string
    unit: string
  }[] = [
    {
      key: 'workouts',
      value: number.format(facts.workouts?.value ?? 0),
      unit: t('workoutsUnit'),
    },
    onTargetDays === null
      ? { key: 'logged', value: number.format(facts.logged_days?.value ?? 0), unit: t('days') }
      : { key: 'onTarget', value: onTargetDays, unit: t('days') },
    {
      key: 'weight',
      value: weightChange === undefined ? t('noWeight') : signed.format(weightChange.value),
      unit: weightChange === undefined ? '' : 'kg',
    },
  ]

  const language = localeSchema.catch('zh').parse(locale)
  const text = row.report?.[language]
  const summary = text === undefined ? null : fillFacts(text.summary, facts, language)
  const next = text === undefined ? null : fillFacts(text.next, facts, language)

  return (
    <>
      <dl className="grid grid-cols-3 gap-12">
        {stats.map(({ key, value, unit }) => (
          <div key={key} className="flex flex-col-reverse">
            <dt className="text-label text-ink-2">{t(key)}</dt>
            <dd className="flex items-baseline gap-4 whitespace-nowrap">
              <span className="num text-section">{value}</span>
              {unit !== '' && <span className="text-label text-ink-2">{unit}</span>}
            </dd>
          </div>
        ))}
      </dl>
      {summary !== null && next !== null && (
        <div className="flex flex-col gap-4 border-t border-line pt-12" data-testid="weekly-text">
          <p className="text-label text-accent">{t('aiTag')}</p>
          <p className="text-body">{keepTogether(summary)}</p>
          <p className="text-body text-ink-2">{keepTogether(next)}</p>
        </div>
      )}
      {row.report === null && lighter && (
        <p className="border-t border-line pt-12 text-body" data-testid="lighter-week">
          {t('lighterWeek')}
        </p>
      )}
    </>
  )
}
