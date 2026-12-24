'use client'

import {
  fillFacts,
  type LocalDate,
  localeSchema,
  reportWeekStart,
  type WeeklySummaryRow,
} from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useCallback, useState } from 'react'

import { db } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'
import { formatShortDay } from '@/features/history/dates'
import { cardRowClass, CardRowContent } from '@/ui/card-row'
import { Pressable } from '@/ui/pressable'
import { Sheet } from '@/ui/sheet'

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
 * The weekly report on Today (M5-06): a row with last week's workouts,
 * on-target food days and weight change, worked out by the server's weekly
 * job, that opens a sheet with the same figures and, for a member of the `ai`
 * group, the model's summary and one focus for this week, every number filled
 * in from the same snapshot. It stays until next Monday's report replaces it.
 */
export function WeeklyReportRow({ today }: { today: LocalDate }) {
  const t = useTranslations('today.weeklyReport')
  const locale = useLocale()
  const [open, setOpen] = useState(false)
  const stored = useWeeklyReport(today)
  if (stored === undefined || stored === null) return null

  const { facts, weekStart, weekEnd } = stored.snapshot
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })
  const signed = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 1,
    signDisplay: 'exceptZero',
  })
  const onTarget = facts.on_target_days
  const onTargetDays = `${number.format(onTarget?.value ?? 0)}/${number.format(facts.logged_days?.value ?? 0)}`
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
          value: onTargetDays,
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

  const hint = [
    t('rowWorkouts', { count: facts.workouts?.value ?? 0 }),
    onTarget === undefined
      ? t('rowLogged', { count: facts.logged_days?.value ?? 0 })
      : t('rowOnTarget', { days: onTargetDays }),
    ...(weightChange === undefined ? [] : [`${signed.format(weightChange.value)} kg`]),
  ].join(' · ')

  return (
    <>
      <Pressable
        className={cardRowClass}
        onClick={() => {
          setOpen(true)
        }}
      >
        <CardRowContent title={t('title')}>
          <span className="num text-label text-ink-2">{hint}</span>
        </CardRowContent>
      </Pressable>
      <Sheet
        open={open}
        onClose={() => {
          setOpen(false)
        }}
        title={t('title')}
        closeLabel={t('close')}
      >
        <p className="text-label text-ink-2">
          {t('span', {
            from: formatShortDay(weekStart, locale),
            to: formatShortDay(weekEnd, locale),
          })}
        </p>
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
      </Sheet>
    </>
  )
}
