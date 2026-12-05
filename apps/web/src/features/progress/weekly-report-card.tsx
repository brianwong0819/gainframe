'use client'

import {
  dismissedThisWeek,
  fillFacts,
  type LocalDate,
  localeSchema,
  reportWeekStart,
  type WeeklySummaryRow,
} from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useCallback } from 'react'

import { db, repositories } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'
import { formatShortDay } from '@/features/history/dates'
import { CloseIcon } from '@/ui/close-icon'
import { Pressable } from '@/ui/pressable'

const loadDismissals = () => db.dismissals.where('card').equals('weeklyReport').toArray()

// Last week's report as the server stored it (M5-06), or null before Monday's
// job has run for this device's account.
function useWeeklyReport(today: LocalDate) {
  const read = useCallback(
    async (): Promise<WeeklySummaryRow | null> =>
      (
        await db.weeklySummaries
          .where('weekStart')
          .equals(reportWeekStart(today))
          .filter((row) => row.deletedAt === null)
          .toArray()
      )
        .toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .at(0) ?? null,
    [today],
  )
  return useLiveQuery(read)
}

/**
 * The weekly report on Today (M5-06): last week's workouts, on-target food
 * days and weight change, worked out by the server's weekly job, and for a
 * member of the `ai` group the model's summary and one focus for this week,
 * every number filled in from the same snapshot. The × hides it until next
 * Monday, when the next report replaces it, through a synced row (L-051).
 */
export function WeeklyReportCard({ today }: { today: LocalDate }) {
  const t = useTranslations('today.weeklyReport')
  const locale = useLocale()
  const stored = useWeeklyReport(today)
  const dismissals = useLiveQuery(loadDismissals)
  if (stored === undefined || stored === null || dismissals === undefined) return null
  if (dismissedThisWeek(dismissals, today)) return null

  const { facts, weekStart, weekEnd } = stored.snapshot
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })
  const signed = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 1,
    signDisplay: 'exceptZero',
  })
  const onTarget = facts.on_target_days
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
    onTarget === undefined
      ? { key: 'logged', value: number.format(facts.logged_days?.value ?? 0), unit: t('days') }
      : {
          key: 'onTarget',
          value: `${number.format(onTarget.value)}/${number.format(facts.logged_days?.value ?? 0)}`,
          unit: t('days'),
        },
    {
      key: 'weight',
      value: weightChange === undefined ? t('noWeight') : signed.format(weightChange.value),
      unit: weightChange === undefined ? '' : 'kg',
    },
  ]

  const language = localeSchema.catch('zh').parse(locale)
  const text = stored.report?.[language]
  const summary = text === undefined ? null : fillFacts(text.summary, facts, language)
  const next = text === undefined ? null : fillFacts(text.next, facts, language)

  return (
    <section
      aria-labelledby="weekly-report-heading"
      className="flex flex-col gap-12 rounded-group bg-surface p-16"
    >
      <div className="-mt-8 -mr-8 flex items-center justify-between gap-12">
        <h2 id="weekly-report-heading" className="text-label text-ink-2">
          {t('heading', {
            from: formatShortDay(weekStart, locale),
            to: formatShortDay(weekEnd, locale),
          })}
        </h2>
        <Pressable
          aria-label={t('dismiss')}
          onClick={() => {
            void repositories.dismissals.create({ card: 'weeklyReport', localDate: today })
          }}
          className="shrink-0 rounded-full p-12 text-ink-3"
        >
          <CloseIcon />
        </Pressable>
      </div>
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
          <p className="text-body">{summary}</p>
          <p className="text-body text-ink-2">{next}</p>
        </div>
      )}
    </section>
  )
}
