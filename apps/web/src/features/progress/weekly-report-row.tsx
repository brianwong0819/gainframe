'use client'

import { type LocalDate, reportWeekStart, type WeeklySummaryRow } from '@gainframe/shared'
import { useTranslations } from 'next-intl'
import { useCallback, useState } from 'react'

import { db } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'
import { cardRowClass, CardRowContent } from '@/ui/card-row'
import { Pressable, PressableLink } from '@/ui/pressable'
import { Sheet } from '@/ui/sheet'

import { useOnTargetDays, useReportSpan, useSignedKg, WeeklyReportBody } from './weekly-report'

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
 * job, that opens the whole report in a sheet, with a link to the earlier ones
 * (M5-08). It stays until next Monday's report replaces it.
 */
export function WeeklyReportRow({ today }: { today: LocalDate }) {
  const t = useTranslations('today.weeklyReport')
  const span = useReportSpan()
  const onTargetDays = useOnTargetDays()
  const signed = useSignedKg()
  const [open, setOpen] = useState(false)
  const stored = useWeeklyReport(today)
  if (stored === undefined || stored === null) return null

  const { facts } = stored.snapshot
  const days = onTargetDays(stored.snapshot)
  const weightChange = facts.weight_change
  const hint = [
    t('rowWorkouts', { count: facts.workouts?.value ?? 0 }),
    days === null
      ? t('rowLogged', { count: facts.logged_days?.value ?? 0 })
      : t('rowOnTarget', { days }),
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
        <p className="text-label text-ink-2">{span(stored.snapshot)}</p>
        <WeeklyReportBody row={stored} />
        <PressableLink
          href="/progress/reports"
          className="rounded-full bg-sunk px-16 py-12 text-center text-body font-semibold text-ink"
        >
          {t('past')}
        </PressableLink>
      </Sheet>
    </>
  )
}
